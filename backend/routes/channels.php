<?php

use App\Models\Conversation;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

// Tout ce qui concerne une personne : messages, lectures, changements de groupe.
Broadcast::channel('user.{id}', fn (User $user, int $id) => $user->id === $id);

// Qui est en ligne. Une personne qui masque sa présence n'y entre pas, et ne voit donc pas celle des autres.
Broadcast::channel('online', fn (User $user) => $user->hide_last_seen ? false : ['id' => $user->id]);

// Conversation ouverte à l'écran : sert à « est en train d'écrire ».
Broadcast::channel('conversation.{conversation}', fn (User $user, Conversation $conversation) => $conversation->hasMember($user)
    ? ['id' => $user->id, 'name' => $user->name]
    : false);
