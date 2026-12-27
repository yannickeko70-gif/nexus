<?php

return [
    'array' => 'This field must be a list.',
    'current_password' => 'The current password is incorrect.',
    'distinct' => 'Someone is listed twice.',
    'email' => 'Enter a valid email address.',
    'exists' => 'This item can\'t be found.',
    'file' => 'This file is invalid.',
    'image' => 'Choose an image.',
    'in' => 'This value isn\'t accepted.',
    'integer' => 'This field must be a number.',
    'max' => [
        'array' => 'Up to :max items.',
        'file' => 'The file is over the size limit (:max KB).',
        'numeric' => 'Maximum: :max.',
        'string' => 'Up to :max characters.',
    ],
    'mimes' => 'This file type isn\'t accepted.',
    'min' => [
        'array' => 'Choose at least :min.',
        'file' => 'The file is too small.',
        'numeric' => 'Minimum: :min.',
        'string' => 'At least :min characters.',
    ],
    'not_in' => 'This value isn\'t accepted.',
    'regex' => 'This format isn\'t accepted.',
    'required' => 'This field is required.',
    'required_if' => 'This field is required.',
    'required_without' => 'Write a message or add a file.',
    'string' => 'This field must be text.',
    'unique' => 'This value is already taken.',
    'uploaded' => 'The file couldn\'t be sent. It may be too large.',
    'digits' => 'The code has :digits digits.',
    'boolean' => 'This value isn\'t accepted.',
    'size' => ['string' => 'This value is invalid.'],
    'required_with' => 'This field is required.',
    'uuid' => 'This identifier is invalid.',

    'custom' => [
        'username' => [
            'regex' => 'Use only unaccented letters, digits, dots or underscores.',
            'unique' => 'This username is taken.',
        ],
        'email' => ['unique' => 'An account already exists with this address.'],
        'files' => ['max' => ['array' => 'Up to :max files per message.']],
        'files.*' => ['max' => ['file' => 'A file is over the 4 MB limit.']],
        'user_id' => ['not_in' => 'Choose someone other than yourself.'],
    ],

    'attributes' => [],
];
