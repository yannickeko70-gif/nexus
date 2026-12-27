<?php

namespace App\Http\Controllers;

use App\Http\Resources\MessageResource;
use App\Models\Message;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class SearchController extends Controller
{
    /** Cherche dans toutes mes conversations, ou dans une seule. */
    public function __invoke(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'q' => ['required', 'string', 'min:2', 'max:100'],
            'conversation_id' => ['nullable', 'integer'],
        ]);

        return MessageResource::collection(
            Message::whereIn('conversation_id', $request->user()->conversations()->select('conversations.id'))
                ->when($data['conversation_id'] ?? null, fn ($query, $id) => $query->where('conversation_id', $id))
                ->where('type', Message::TEXT)
                ->whereNull('deleted_at')
                ->whereLike('body', '%'.addcslashes($data['q'], '%_\\').'%')
                ->with(Message::DISPLAY)
                ->orderByDesc('id')
                ->limit(30)
                ->get()
        );
    }
}
