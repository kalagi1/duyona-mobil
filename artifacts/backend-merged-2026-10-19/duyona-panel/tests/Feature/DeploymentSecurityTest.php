<?php

namespace Tests\Feature;

use Tests\TestCase;

class DeploymentSecurityTest extends TestCase
{
    public function test_migrations_cannot_be_run_over_public_http(): void
    {
        $this->get('/run-migrations')->assertNotFound();
        $this->post('/run-migrations')->assertNotFound();
    }
}
