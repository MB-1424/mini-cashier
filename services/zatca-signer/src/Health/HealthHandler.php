<?php

declare(strict_types=1);

namespace MiniCashier\Signer\Health;

use MiniCashier\Signer\Http\JsonResponse;

/**
 * Liveness check. It never touches the signing key or the certificate (rule 12).
 */
final readonly class HealthHandler
{
    public function handle(): JsonResponse
    {
        return new JsonResponse(200, ['status' => 'ok', 'service' => 'zatca-signer']);
    }
}
