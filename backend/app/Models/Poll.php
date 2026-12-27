<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Les réponses d'un sondage. La question est le texte du message. */
#[Fillable(['message_id', 'multiple', 'closed_at'])]
class Poll extends Model
{
    public const MAX_OPTIONS = 10;

    protected $attributes = ['closed_at' => null];

    protected function casts(): array
    {
        return ['multiple' => 'boolean', 'closed_at' => 'datetime'];
    }

    public function options(): HasMany
    {
        return $this->hasMany(PollOption::class)->orderBy('id');
    }
}
