<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;
use SimpleXMLElement;
use ZipArchive;

class PayslipWorkbook
{
    public function sheets(string $path, ?string $selected = null, bool $csv = false): array
    {
        if ($csv) {
            return $this->csv($path, $selected);
        }
        if (! class_exists(ZipArchive::class) || ! function_exists('simplexml_load_string')) {
            $this->invalid('Excel import requires the PHP ZIP and SimpleXML extensions.');
        }
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            $this->invalid('The Excel workbook could not be opened.');
        }

        try {
            $workbook = $this->xml($zip, 'xl/workbook.xml');
            $relationships = [];
            foreach ($this->xml($zip, 'xl/_rels/workbook.xml.rels')->Relationship as $relationship) {
                $relationships[(string) $relationship['Id']] = (string) $relationship['Target'];
            }
            $strings = [];
            if ($zip->locateName('xl/sharedStrings.xml') !== false) {
                foreach ($this->xml($zip, 'xl/sharedStrings.xml')->si as $item) {
                    $strings[] = $this->string($item);
                }
            }
            $sheets = [];
            foreach ($workbook->sheets->sheet as $sheet) {
                $name = (string) $sheet['name'];
                $target = $relationships[(string) $sheet->attributes('http://schemas.openxmlformats.org/officeDocument/2006/relationships')['id']] ?? '';
                $target = ltrim(str_starts_with($target, '/') ? $target : 'xl/'.$target, '/');
                if (! preg_match('~^xl/worksheets/[a-zA-Z0-9_.-]+\.xml$~D', $target)) {
                    continue;
                }
                $rows = $this->rows($this->xml($zip, $target), $strings, $selected === $name);
                $parsed = $this->describe($name, $rows, $selected === $name);
                if ($parsed === null) {
                    continue;
                }
                if ($selected === $name) {
                    return $parsed;
                }
                $sheets[] = $parsed;
            }

            return $sheets;
        } finally {
            $zip->close();
        }
    }

    private function describe(string $name, array $rows, bool $includeRows): ?array
    {
        if (strtoupper(trim((string) ($rows[8]['A'] ?? ''))) !== 'EMPLOYEE NAME') {
            return null;
        }
        $dates = [];
        foreach ([3, 4, 5] as $number) {
            $date = $this->date($rows[$number]['C'] ?? '');
            $date ??= $this->date($rows[$number]['B'] ?? '');
            if ($date === null) {
                return null;
            }
            $dates[] = $date;
        }
        [$payDate, $periodStart, $periodEnd] = $dates;
        $headers = array_map(fn ($value) => strtoupper(trim((string) $value)), $rows[8]);
        $half = substr($periodStart, -2) === '26' && substr($periodEnd, -2) === '10';
        $monthEnd = substr($periodStart, -2) === '11' && substr($periodEnd, -2) === '25';
        $netHeader = "NET PAY AFTER GOV'T CONT. (USE ON THE ".($half ? '15TH' : '30TH').')';
        $carryHeader = collect($headers)->first(fn ($header) => str_starts_with($header, 'DEFICIT FROM '));
        $legacyNetHeader = "NET PAY AFTER GOV'T CONT. (USE ON THE 30TH)";
        $carryForward = $half && ! in_array($netHeader, $headers, true)
            && $carryHeader && in_array($legacyNetHeader, $headers, true) && in_array('NET PAY', $headers, true);
        if ($carryForward) {
            $netHeader = $legacyNetHeader;
        }
        if ((! $half && ! $monthEnd) || $periodStart > $periodEnd || $periodEnd > $payDate
            || ! in_array($netHeader, $headers, true) || ! in_array('GROSS PAY', $headers, true)) {
            return null;
        }

        $sheet = compact('name', 'payDate', 'periodStart', 'periodEnd');
        if ($includeRows) {
            $sheet['rows'] = $this->payrollRows($rows, $headers, $netHeader, $monthEnd, $carryForward ? $carryHeader : null);
        }

        return $sheet;
    }

    private function date(string $value): ?string
    {
        $value = trim($value);
        if (is_numeric($value) && $value >= 36526 && $value <= 73050) {
            return CarbonImmutable::create(1899, 12, 30)->addDays((int) $value)->toDateString();
        }
        if (preg_match('~^(\d{1,2})/(\d{1,2})/(\d{2}|\d{4})$~D', $value, $match)) {
            $year = (int) $match[3] + (strlen($match[3]) === 2 ? 2000 : 0);
            $value = sprintf('%04d-%02d-%02d', $year, $match[1], $match[2]);
        }
        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $value, $match)
            && checkdate((int) $match[2], (int) $match[3], (int) $match[1])) {
            return $value;
        }

        return null;
    }

    private function csv(string $path, ?string $selected): array
    {
        $file = fopen($path, 'rb');
        if ($file === false) {
            $this->invalid('The CSV could not be opened.');
        }
        $rows = [];
        try {
            while (($values = fgetcsv($file, 0, ',', '"', '')) !== false) {
                $number = count($rows) + 1;
                if ($number > ($selected === null ? 8 : 1000)) {
                    break;
                }
                if (count($values) > 200) {
                    $this->invalid('The CSV has too many columns.');
                }
                $rows[$number] = [];
                foreach ($values as $index => $value) {
                    $value = trim((string) $value);
                    if (! mb_check_encoding($value, 'UTF-8') || str_contains($value, "\0")) {
                        $this->invalid('Save the payroll worksheet as CSV UTF-8 and upload it again.');
                    }
                    if ($number > 8 && preg_match('/^-?\d{1,3}(,\d{3})+(\.\d+)?$/D', $value)) {
                        $value = str_replace(',', '', $value);
                    }
                    $column = ($index >= 26 ? chr(64 + intdiv($index, 26)) : '').chr(65 + $index % 26);
                    $rows[$number][$column] = $value;
                }
            }
        } finally {
            fclose($file);
        }
        $name = 'CSV payroll';
        $sheet = $this->describe($name, $rows, $selected === $name);
        if ($sheet === null || ($selected !== null && $selected !== $name)) {
            return [];
        }

        return $selected === null ? [$sheet] : $sheet;
    }

    private function xml(ZipArchive $zip, string $name): SimpleXMLElement
    {
        $size = $zip->statName($name)['size'] ?? 0;
        if ($size === 0 || $size > 8_000_000) {
            $this->invalid('The workbook contains a missing or oversized worksheet.');
        }
        $data = $zip->getFromName($name);
        $xml = is_string($data) && ! preg_match('/<!DOCTYPE/i', $data)
            ? @simplexml_load_string($data, SimpleXMLElement::class, LIBXML_NONET)
            : false;
        if (! $xml) {
            $this->invalid('The workbook contains invalid Excel data.');
        }

        return $xml;
    }

    private function string(SimpleXMLElement $node): string
    {
        $text = (string) $node->t;
        foreach ($node->r as $run) {
            $text .= (string) $run->t;
        }

        return $text;
    }

    private function rows(SimpleXMLElement $sheet, array $strings, bool $all): array
    {
        $rows = [];
        foreach ($sheet->sheetData->row as $row) {
            $number = (int) $row['r'];
            if ($number > ($all ? 1000 : 8)) {
                break;
            }
            foreach ($row->c as $cell) {
                $column = rtrim((string) $cell['r'], '0123456789');
                $value = (string) $cell->v;
                $rows[$number][$column] = match ((string) $cell['t']) {
                    's' => $strings[(int) $value] ?? '',
                    'inlineStr' => $this->string($cell->is),
                    'e' => '#EXCEL_ERROR',
                    default => isset($cell->f) && $value === '' ? '#MISSING_CACHE' : $value,
                };
            }
        }

        return $rows;
    }

    private function payrollRows(array $rows, array $headers, string $netHeader, bool $monthEnd, ?string $carryHeader): array
    {
        $result = [];
        $basicColumns = array_keys($headers, 'BASIC PAY', true);
        if (count($basicColumns) !== 2) {
            $this->invalid('The worksheet must contain the Basic Pay rate and Basic Pay amount columns.');
        }
        $variableRate = collect($headers)->search(fn ($value) => str_starts_with($value, 'VARIABLE ALLOWANCES'));
        foreach ($rows as $number => $row) {
            $name = trim($row['A'] ?? '');
            if ($number <= 8 || $name === '') {
                continue;
            }
            if (strtoupper($name) === 'TOTAL') {
                break;
            }
            $position = trim($row[array_search('POSITION', $headers, true)] ?? '');
            $read = fn (string $header) => $row[array_search($header, $headers, true)] ?? '';
            $gross = $read('GROSS PAY');
            $net = $read($netHeader);
            $result[$number] = compact('name', 'position');
            if (! is_numeric($gross) || ! is_numeric($net) || (float) $gross <= 0 || (float) $net < 0) {
                $result[$number]['error'] = 'Missing, invalid, or zero payroll amounts.';
                continue;
            }
            $cents = fn ($value) => (int) round(((float) $value) * 100);
            $items = [
                ['Basic Pay', $row[$basicColumns[0]] ?? '', $read('TOTAL REG HOURS'), $row[$basicColumns[1]] ?? ''],
                ['Variable Allowances', $row[$variableRate] ?? '', $read('TOTAL REG HOURS'), $read('PERMANENT ALLOWANCES')],
                ['Night Shift Differential', $read('ND PREMIUM RATE'), $read('ND HOURS (USE ND+OT)'), $read('ND PAY')],
                ['Overtime', $read('OT RATE'), $read('OT HOURS'), $read('OT PAY')],
                ['Overtime with Night Differential', $read('OT+ND RATE'), $read('OT+ND HOURS'), $read('OT-ND PAY')],
                ['Rest Day / SNWH Work Premium', count(array_keys($headers, 'SPECIAL/REST HRS*', true)) === 2
                    ? ($row[array_keys($headers, 'SPECIAL/REST HRS*', true)[1]] ?? '') : '',
                    $read('SPECIAL/REST HRS*'), $read('SPECIAL/REST PREMIUM')],
                ['Regular Holiday', '', $read('REG HOLIDAY HRS*'), $read('REG HOLIDAY PREMIUM')],
                ['Fixed / Other Allowances', '', '', $read('OTHER ALLOWANCES')],
            ];
            $values = array_merge(...array_map(fn ($item) => array_slice($item, 1), $items));
            $adjustedSss = $read('FINAL ADJUSTED SSS DEDUCTION FOR 30TH');
            $contributions = [$monthEnd && $adjustedSss !== '' ? $adjustedSss : $read('SSS - EE'), $read('PHIC - EE'), $read('HDMF - EE')];
            if (array_filter([...$values, ...$contributions], fn ($value) => $value !== '' && ! is_numeric($value))
                || abs($cents(array_sum(array_map('floatval', array_column($items, 3)))) - $cents($gross)) > 1) {
                $result[$number]['error'] = 'The worksheet amounts could not be reconciled. Check formulas and save the workbook in Excel.';
                continue;
            }
            $earnings = [];
            foreach ($items as [$label, $rate, $hours, $amount]) {
                if ($label === 'Overtime' && $cents($amount) === 0 && $cents($items[4][3]) !== 0) {
                    continue;
                }
                $earnings[] = ['label' => $label, 'rate' => $rate === '' ? null : $rate, 'hours' => $hours === '' ? null : $hours, 'amount_cents' => $cents($amount)];
            }
            $deductions = [];
            $grossCents = $cents($gross);
            if ($carryHeader !== null) {
                $carry = $read($carryHeader);
                $otherDeductions = $read('DEDUCTIONS');
                $beforeContributions = $read('NET PAY');
                $declaredDeductions = $read('TOTAL DEDUCTIONS (EE + OTHER DEDUCTIONS)');
                if (! is_numeric($beforeContributions) || ! is_numeric($declaredDeductions)
                    || ($carry !== '' && ! is_numeric($carry))
                    || ($otherDeductions !== '' && ! is_numeric($otherDeductions))
                    || abs($cents($beforeContributions) - $grossCents - $cents($carry) + $cents($otherDeductions)) > 1
                    || abs($cents($beforeContributions) - $cents($net) + $cents($otherDeductions) - $cents($declaredDeductions)) > 1) {
                    $result[$number]['error'] = 'The previous-cutoff adjustment or deductions do not reconcile with the net pay.';
                    continue;
                }
                $grossCents = $cents($beforeContributions) + $cents($otherDeductions);
                $adjustment = $grossCents - $cents($gross);
                if ($adjustment !== 0) {
                    $earnings[] = ['label' => 'Previous cutoff adjustment', 'rate' => null, 'hours' => null, 'amount_cents' => $adjustment];
                }
            }
            $total = $grossCents - $cents($net);
            $other = $total - array_sum(array_map($cents, $contributions));
            if ($total < 0 || $other < -1) {
                $result[$number]['error'] = 'Contribution columns exceed the deductions implied by net pay.';
                continue;
            }
            foreach (array_combine(['SSS Contribution', 'PhilHealth Premium', 'Pag-IBIG Fund'], $contributions) as $label => $amount) {
                $deductions[] = ['label' => $label, 'amount_cents' => $cents($amount)];
            }
            if ($other > 0) {
                $deductions[] = ['label' => 'Other deductions (workbook balance)', 'amount_cents' => $other];
            }
            $result[$number] += compact('earnings', 'deductions') + ['gross' => $grossCents, 'net' => $cents($net), 'deduction' => $total];
        }

        return $result;
    }

    private function invalid(string $message): never
    {
        throw ValidationException::withMessages(['workbook' => $message]);
    }
}
