<?php

return [
    'array' => 'Ce champ doit être une liste.',
    'current_password' => 'Le mot de passe actuel est incorrect.',
    'distinct' => 'Une personne est présente deux fois.',
    'email' => 'Entre une adresse e-mail valide.',
    'exists' => 'Cet élément est introuvable.',
    'file' => 'Ce fichier est invalide.',
    'image' => 'Choisis une image.',
    'in' => 'Cette valeur n\'est pas acceptée.',
    'integer' => 'Ce champ doit être un nombre.',
    'max' => [
        'array' => 'Maximum : :max éléments.',
        'file' => 'Le fichier dépasse la taille maximale (:max Ko).',
        'numeric' => 'Maximum : :max.',
        'string' => 'Maximum : :max caractères.',
    ],
    'mimes' => 'Ce type de fichier n\'est pas accepté.',
    'min' => [
        'array' => 'Choisis au moins :min élément.',
        'file' => 'Le fichier est trop petit.',
        'numeric' => 'Minimum : :min.',
        'string' => 'Minimum : :min caractères.',
    ],
    'not_in' => 'Cette valeur n\'est pas acceptée.',
    'regex' => 'Ce format n\'est pas accepté.',
    'required' => 'Ce champ est obligatoire.',
    'required_if' => 'Ce champ est obligatoire.',
    'required_without' => 'Écris un message ou ajoute un fichier.',
    'string' => 'Ce champ doit être du texte.',
    'unique' => 'Cette valeur est déjà utilisée.',
    'uploaded' => 'Le fichier n\'a pas pu être envoyé. Il est peut-être trop lourd.',
    'digits' => 'Le code contient :digits chiffres.',
    'boolean' => 'Cette valeur n\'est pas acceptée.',
    'size' => ['string' => 'Cette valeur est invalide.'],
    'required_with' => 'Ce champ est obligatoire.',
    'uuid' => 'Cet identifiant est invalide.',

    'custom' => [
        'username' => [
            'regex' => 'Utilise seulement des lettres sans accent, des chiffres, un point ou un tiret bas.',
            'unique' => 'Ce pseudo est déjà pris.',
        ],
        'email' => ['unique' => 'Un compte existe déjà avec cette adresse.'],
        'files' => ['max' => ['array' => 'Maximum : :max fichiers par message.']],
        'files.*' => ['max' => ['file' => 'Un fichier dépasse la limite de 4 Mo.']],
        'user_id' => ['not_in' => 'Choisis une autre personne que toi.'],
    ],

    'attributes' => [],
];
