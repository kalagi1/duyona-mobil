<?php

namespace App\Http\Controllers\Api\User\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RegisterRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            "name" => "required|string|max:255",
            "email" => "required|string|email|max:255|unique:users",
            "password" => "required|string|min:8",
            "phone" => "required|string|max:15|unique:users",
            "gender" => "required|in:erkek,kadin,belirsiz",
            "birth_date" => "required|date_format:Y-m-d",
        ];
    }

    /**
     * Get custom error messages for validator errors.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            "name.required" => "İsim alanı zorunludur.",
            "name.string" => "İsim metin tipinde olmalıdır.",
            "name.max" => "İsim en fazla 255 karakter olabilir.",

            "email.required" => "E-posta adresi zorunludur.",
            "email.string" => "E-posta adresi metin tipinde olmalıdır.",
            "email.email" => "Geçerli bir e-posta adresi giriniz.",
            "email.max" => "E-posta adresi en fazla 255 karakter olabilir.",
            "email.unique" => "Bu e-posta adresi zaten kayıtlı.",

            "password.required" => "Şifre alanı zorunludur.",
            "password.string" => "Şifre metin tipinde olmalıdır.",
            "password.min" => "Şifre en az 8 karakter olmalıdır.",

            "phone.required" => "Telefon numarası zorunludur.",
            "phone.string" => "Telefon numarası metin tipinde olmalıdır.",
            "phone.max" => "Telefon numarası en fazla 15 karakter olabilir.",
            "phone.unique" => "Bu telefon numarası zaten kayıtlı.",

            "gender.required" => "Cinsiyet seçimi zorunludur.",
            "gender.in" => "Cinsiyet yalnızca 'erkek' veya 'kadın' olabilir.",

            "birth_date.required" => "Doğum tarihi zorunludur.",
            "birth_date.date_format" => "Doğum tarihi formatı geçersiz. (Y-m-d biçiminde olmalı, örnek: 1990-05-21)",
        ];
    }
}
