<?php

declare(strict_types=1);

namespace MiniCashier\Signer\Http;

use MiniCashier\Signer\Health\HealthHandler;

/**
 * Maps a request to its handler. The service has a handful of fixed routes, so it needs no
 * router library; handlers are plain classes and the choice stays reversible (rule 4).
 */
final readonly class FrontController
{
    public function __construct(private HealthHandler $health) {}

    public function handle(string $method, string $path): JsonResponse
    {
        if ($path !== '/health') {
            return JsonResponse::problem(404, 'NOT_FOUND', 'Not found', false);
        }

        if ($method !== 'GET') {
            return JsonResponse::problem(405, 'METHOD_NOT_ALLOWED', 'Method not allowed', false);
        }

        return $this->health->handle();
    }
}
