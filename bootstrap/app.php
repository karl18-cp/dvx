<?php

use App\Http\Middleware\EnsureAssessmentManager;
use App\Http\Middleware\EnsureQaViewer;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(\App\Http\Middleware\ResolveOpaquePageUrl::class);
        $middleware->alias([
            'assessment.manager' => EnsureAssessmentManager::class,
            'qa.viewer' => EnsureQaViewer::class,
            'permission' => \App\Http\Middleware\EnsurePermission::class,
        ]);
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->web(prepend: [\App\Http\Middleware\LimitConcurrentGameRequests::class], append: [
            \App\Http\Middleware\EnsureActiveAccount::class,
            \App\Http\Middleware\RestrictAccountingAccess::class,
            HandleAppearance::class,
            \App\Http\Middleware\RestrictTraineeAccess::class,
            \App\Http\Middleware\RestrictQaAdminAccess::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->dontFlash(['account_number', 'account_holder', 'notes']);
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
