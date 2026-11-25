<?php

declare(strict_types=1);

use PhpCsFixer\Config;
use PhpCsFixer\Finder;

// Rule 2: PER Coding Style, and `declare(strict_types=1)` in every file.
return new Config()
    ->setRiskyAllowed(true)
    ->setRules([
        '@PER-CS' => true,
        'declare_strict_types' => true,
        'strict_comparison' => true,
        'strict_param' => true,
        'no_unused_imports' => true,
        'ordered_imports' => true,
    ])
    ->setFinder(
        new Finder()
            ->in([__DIR__ . '/src', __DIR__ . '/tests', __DIR__ . '/public'])
            ->append([__FILE__]),
    );
