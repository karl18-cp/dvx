<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

class CallEvaluationUploadConfigurationTest extends TestCase
{
    public function test_project_php_runtime_accepts_the_configured_recording_limit(): void
    {
        $root = dirname(__DIR__, 2);
        $files = [$root.'/php.ini'];
        // The local PHP installation is optional and ignored by Git.
        if (is_file($root.'/.php-runtime/php.ini')) {
            $files[] = $root.'/.php-runtime/php.ini';
        }

        foreach ($files as $file) {
            $ini = parse_ini_file($file, false, INI_SCANNER_RAW);
            $this->assertIsArray($ini, $file);
            $this->assertSame('250M', $ini['upload_max_filesize'] ?? null, $file);
            $this->assertSame('260M', $ini['post_max_size'] ?? null, $file);
            $this->assertNotEmpty($ini['upload_tmp_dir'] ?? null, $file);
        }
    }
}
