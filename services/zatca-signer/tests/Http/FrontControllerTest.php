<?php

declare(strict_types=1);

namespace MiniCashier\Signer\Tests\Http;

use MiniCashier\Signer\Health\HealthHandler;
use MiniCashier\Signer\Http\FrontController;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

final class FrontControllerTest extends TestCase
{
    #[Test]
    public function servesTheHealthCheck(): void
    {
        $response = new FrontController(new HealthHandler())->handle('GET', '/health');

        self::assertSame(200, $response->status);
        self::assertSame('application/json', $response->contentType);
    }

    #[Test]
    public function answersAnUnknownPathWithAProblemThatHasAStableCode(): void
    {
        $response = new FrontController(new HealthHandler())->handle('GET', '/nope');

        self::assertSame(404, $response->status);
        self::assertSame('application/problem+json', $response->contentType);
        self::assertSame('NOT_FOUND', $response->body['code']);
        self::assertFalse($response->body['retryable']);
    }

    #[Test]
    public function rejectsAWrongMethodOnAKnownPath(): void
    {
        $response = new FrontController(new HealthHandler())->handle('POST', '/health');

        self::assertSame(405, $response->status);
        self::assertSame('METHOD_NOT_ALLOWED', $response->body['code']);
    }
}
