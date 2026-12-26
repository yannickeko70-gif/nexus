<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['message_id', 'user_id', 'emoji'])]
class Reaction extends Model
{
    /** À garder identique à REACTIONS dans frontend/src/lib/constants.ts. */
    public const ALLOWED = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥'];
}
