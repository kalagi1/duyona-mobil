<?php

use Illuminate\Support\Str;

if (!function_exists('shorten_text')) {
    function shorten_text($text, $limit = 100) {
        return Str::limit($text, $limit);
    }
}

if(!function_exists('format_date')) {
    function remove_spaces($text) {
        return str_replace(' ', '', $text);
    }
}