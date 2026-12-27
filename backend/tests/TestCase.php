<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** Sans ce réglage, les requêtes de test se présentent comme un navigateur anglais. */
    protected $defaultHeaders = ['Accept-Language' => 'fr'];
}
