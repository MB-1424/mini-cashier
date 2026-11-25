<?php

declare(strict_types=1);

use MiniCashier\Signer\Health\HealthHandler;
use MiniCashier\Signer\Http\FrontController;
use MiniCashier\Signer\Http\JsonResponse;

require dirname(__DIR__) . '/vendor/autoload.php';

// Rule 6: warnings and notices become exceptions, and no detail of a failure reaches the client.
set_error_handler(
    static function (int $severity, string $message, string $file, int $line): never {
        throw new ErrorException($message, 0, $severity, $file, $line);
    },
);

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? null;
    $uri = $_SERVER['REQUEST_URI'] ?? null;
    $path = is_string($uri) ? parse_url($uri, PHP_URL_PATH) : null;

    $response = new FrontController(new HealthHandler())->handle(
        is_string($method) ? $method : '',
        is_string($path) ? $path : '',
    );
} catch (Throwable) {
    $response = JsonResponse::problem(500, 'INTERNAL', 'Internal error', true);
}

http_response_code($response->status);
header('Content-Type: ' . $response->contentType);
header('Cache-Control: no-store');
echo json_encode($response->body, JSON_THROW_ON_ERROR);
