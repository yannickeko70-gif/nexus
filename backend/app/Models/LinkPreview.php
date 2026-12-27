<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['message_id', 'url', 'site', 'title', 'description', 'image_path', 'image_mime'])]
class LinkPreview extends Model
{
    protected $attributes = ['description' => null, 'image_path' => null, 'image_mime' => null];
}
