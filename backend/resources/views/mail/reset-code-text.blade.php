{!! __('Bonjour :name,', ['name' => $name]) !!}

{!! __('Voici ton code pour choisir un nouveau mot de passe :') !!} {{ $code }}

{!! __("Il est valable :minutes minutes et ne sert qu'une fois.", ['minutes' => $minutes]) !!}

{!! __("Tu n'as rien demandé ? Ignore cet e-mail, ton mot de passe ne change pas. Ne donne ce code à personne.") !!}
