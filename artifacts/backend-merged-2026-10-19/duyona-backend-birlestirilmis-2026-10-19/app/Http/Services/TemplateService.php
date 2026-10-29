<?php

namespace App\Http\Services;

class TemplateService
{
    /**
     * Render a template with the given data.
     *
     * @param string $template
     * @param array $data
     * @return string
     */
    public function renderTemplate(string $template, array $data): string
    {
        // Here you would implement the logic to render the template with the provided data.
        // This is a placeholder implementation.
        foreach ($data as $key => $value) {
            $template = str_replace("{{--$key--}}", $value, $template);
        }
        return $template;
    }
}