<?php

declare(strict_types=1);

namespace MiniCashier\Signer\Tests\Health;

use MiniCashier\Signer\Health\HealthHandler;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

final class HealthHandlerTest extends TestCase
{
    #[Test]
    public function reportsThatTheServiceIsUp(): void
    {
        $response = new HealthHandler()->handle();

        self::assertSame(200, $response->status);
        self::assertSame(['status' => 'ok', 'service' => 'zatca-signer'], $response->body);
    }
}
