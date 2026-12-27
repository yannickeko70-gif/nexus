<?php

namespace App\Http\Controllers;

use App\Http\Resources\MessageResource;
use App\Models\Attachment;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Reaction;
use App\Services\MessageService;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class MessageController extends Controller
{
    private const PAGE_SIZE = 30;

    public function __construct(private MessageService $messages) {}

    /** Messages du plus récent au plus ancien. « before » : identifiant à partir duquel remonter. */
    public function index(Request $request, Conversation $conversation): JsonResponse
    {
        Gate::authorize('view', $conversation);
        $data = $request->validate(['before' => ['nullable', 'integer']]);

        $messages = $conversation->messages()
            ->with(Message::DISPLAY)
            ->when($data['before'] ?? null, fn ($query, $before) => $query->where('id', '<', $before))
            ->orderByDesc('id')
            ->limit(self::PAGE_SIZE + 1)
            ->get();

        $hasMore = $messages->count() > self::PAGE_SIZE;
        $messages = $messages->take(self::PAGE_SIZE);

        return response()->json([
            'data' => MessageResource::collection($messages),
            'next_before' => $hasMore ? $messages->last()->id : null,
        ]);
    }

    public function show(Message $message): JsonResponse
    {
        Gate::authorize('view', $message->conversation);

        return $this->respond($message);
    }

    public function store(Request $request, Conversation $conversation): JsonResponse
    {
        Gate::authorize('write', $conversation);

        // Les formulaires envoient « \r\n » pour chaque retour à la ligne : on garde « \n », compté une seule fois.
        if (is_string($body = $request->input('body'))) {
            $request->merge(['body' => str_replace("\r\n", "\n", $body)]);
        }

        $data = $request->validate([
            'body' => ['required_without:files', 'nullable', 'string', 'max:'.Message::MAX_LENGTH],
            'client_id' => ['nullable', 'uuid'],
            'reply_to_id' => [
                'nullable', 'integer',
                Rule::exists('messages', 'id')->where('conversation_id', $conversation->id)->where('type', Message::TEXT),
            ],
            'files' => ['array', 'max:'.Attachment::MAX_FILES, function (string $attribute, mixed $files, Closure $fail) {
                $total = collect($files)->sum(fn ($file) => $file instanceof UploadedFile ? $file->getSize() : 0);
                if ($total > Attachment::MAX_KILOBYTES * 1024) {
                    $fail('Les fichiers dépassent 4 Mo au total.');
                }
            }],
            'voice' => ['nullable', 'array:duration,waveform', function (string $attribute, mixed $voice, Closure $fail) use ($request) {
                $files = $request->file('files', []);
                if (count($files) !== 1 || ! preg_match('~^(audio/|video/(webm|mp4))~', (string) $files[0]->getMimeType())) {
                    $fail('Ce message vocal est invalide.');
                }
            }],
            'voice.duration' => ['required_with:voice', 'integer', 'min:1', 'max:'.Attachment::MAX_VOICE_SECONDS],
            'voice.waveform' => ['array', 'max:64'],
            'voice.waveform.*' => ['integer', 'min:0', 'max:100'],
            'files.*' => ['file', 'max:'.Attachment::MAX_KILOBYTES, 'mimes:'.implode(',', Attachment::EXTENSIONS)],
        ]);

        $message = $this->messages->send($conversation, $request->user(), $data, $request->file('files', []));

        return $this->respond($message, 201);
    }

    public function update(Request $request, Message $message): JsonResponse
    {
        Gate::authorize('update', $message);
        $hasFiles = $message->attachments()->exists();
        $data = $request->validate([
            'body' => [$hasFiles ? 'nullable' : 'required', 'string', 'max:'.Message::MAX_LENGTH],
        ]);

        return $this->respond($this->messages->edit($message, $data['body'] ?? null));
    }

    public function destroy(Message $message): JsonResponse
    {
        Gate::authorize('delete', $message);

        return $this->respond($this->messages->delete($message));
    }

    public function react(Request $request, Message $message): JsonResponse
    {
        Gate::authorize('react', $message);
        $data = $request->validate(['emoji' => ['required', 'string', Rule::in(Reaction::ALLOWED)]]);

        return $this->respond($this->messages->toggleReaction($message, $request->user(), $data['emoji']));
    }

    private function respond(Message $message, int $status = 200): JsonResponse
    {
        return (new MessageResource($message->load(Message::DISPLAY)))->response()->setStatusCode($status);
    }
}
