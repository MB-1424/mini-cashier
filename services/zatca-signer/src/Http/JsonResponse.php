<?php

declare(strict_types=1);

namespace MiniCashier\Signer\Http;

/**
 * An HTTP response as plain data, so that handlers stay free of any framework (rule 4).
 */
final readonly class JsonResponse
{
    /**
     * @param array<string, bool|int|string|null> $body
     */
    public function __construct(
        public int $status,
        public array $body,
        public string $contentType = 'application/json',
    ) {}

    /**
     * An RFC 9457 problem with a stable code and a retryable flag (rule 6).
     * It carries no stack trace, path or key material.
     */
    public static function problem(int $status, string $code, string $title, bool $retryable): self
    {
        return new self(
            $status,
            [
                'type' => 'about:blank',
                'title' => $title,
                'status' => $status,
                'code' => $code,
                'retryable' => $retryable,
            ],
            'application/problem+json',
        );
    }
}
