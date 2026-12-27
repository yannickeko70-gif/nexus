<?php

use App\Http\Controllers\AttachmentController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ConversationController;
use App\Http\Controllers\DailyController;
use App\Http\Controllers\DemoController;
use App\Http\Controllers\InviteController;
use App\Http\Controllers\MemberController;
use App\Http\Controllers\MessageController;
use App\Http\Controllers\PasswordController;
use App\Http\Controllers\PollController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\PushController;
use App\Http\Controllers\SearchController;
use App\Http\Controllers\SecurityController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:register');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');

Route::post('/login/code', [AuthController::class, 'code'])->middleware('throttle:two-factor');
Route::get('/invites/{token}', [InviteController::class, 'show'])->middleware('throttle:invites');

Route::get('/daily', DailyController::class)->middleware('throttle:10,1');

Route::post('/demo', [DemoController::class, 'start'])->middleware('throttle:demo');

Route::post('/password/code', [PasswordController::class, 'sendCode'])->middleware('throttle:password-code');
Route::post('/password/verify', [PasswordController::class, 'verify'])->middleware('throttle:password-verify');
Route::post('/password/reset', [PasswordController::class, 'reset'])->middleware('throttle:password-verify');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/user', [ProfileController::class, 'show']);
    Route::patch('/user', [ProfileController::class, 'update']);
    Route::post('/user/avatar', [ProfileController::class, 'updateAvatar']);
    Route::patch('/user/privacy', [ProfileController::class, 'updatePrivacy']);
    Route::delete('/user', [ProfileController::class, 'destroy'])->middleware('throttle:login');
    Route::put('/user/password', [ProfileController::class, 'updatePassword'])->middleware('throttle:login');

    Route::get('/user/devices', [SecurityController::class, 'devices']);
    Route::delete('/user/devices', [SecurityController::class, 'revokeOthers']);
    Route::delete('/user/devices/{device}', [SecurityController::class, 'revoke']);
    Route::post('/user/two-factor', [SecurityController::class, 'prepare'])->middleware('throttle:login');
    Route::post('/user/two-factor/confirm', [SecurityController::class, 'confirm'])->middleware('throttle:two-factor');
    Route::post('/user/two-factor/codes', [SecurityController::class, 'renewCodes'])->middleware('throttle:login');
    Route::delete('/user/two-factor', [SecurityController::class, 'disable'])->middleware('throttle:login');

    Route::get('/users', [UserController::class, 'index'])->middleware('throttle:search');
    Route::get('/blocks', [UserController::class, 'blocked']);
    Route::post('/users/{user}/block', [UserController::class, 'block']);
    Route::delete('/users/{user}/block', [UserController::class, 'unblock']);
    Route::get('/users/{user}/avatar', [UserController::class, 'avatar']);

    Route::apiResource('conversations', ConversationController::class)->except('destroy');
    Route::patch('/conversations/{conversation}/settings', [ConversationController::class, 'settings']);
    Route::get('/conversations/{conversation}/avatar', [ConversationController::class, 'avatar']);
    Route::post('/conversations/{conversation}/avatar', [ConversationController::class, 'updateAvatar']);
    Route::get('/conversations/{conversation}/media', [ConversationController::class, 'media']);
    Route::post('/delivered', [ConversationController::class, 'delivered']);
    Route::post('/conversations/{conversation}/read', [ConversationController::class, 'read']);
    Route::post('/conversations/{conversation}/members', [MemberController::class, 'store']);
    Route::patch('/conversations/{conversation}/members/{user}', [MemberController::class, 'update'])->withoutScopedBindings();
    Route::delete('/conversations/{conversation}/members/{user}', [MemberController::class, 'destroy'])->withoutScopedBindings();

    Route::put('/conversations/{conversation}/ttl', [ConversationController::class, 'ttl']);
    Route::delete('/conversations/{conversation}/pin', [ConversationController::class, 'unpin']);
    Route::post('/messages/{message}/pin', [ConversationController::class, 'pin']);
    Route::post('/conversations/{conversation}/invite', [InviteController::class, 'store']);
    Route::delete('/conversations/{conversation}/invite', [InviteController::class, 'destroy']);
    Route::post('/invites/{token}/join', [InviteController::class, 'join'])->middleware('throttle:invites');

    Route::post('/conversations/{conversation}/polls', [PollController::class, 'store'])->middleware('throttle:messages');
    Route::put('/messages/{message}/vote', [PollController::class, 'vote'])->middleware('throttle:messages');
    Route::post('/messages/{message}/close', [PollController::class, 'close']);
    Route::post('/messages/{message}/preview', [MessageController::class, 'preview'])->middleware('throttle:previews');
    Route::get('/messages/{message}/preview-image', [MessageController::class, 'previewImage']);

    Route::get('/conversations/{conversation}/messages', [MessageController::class, 'index']);
    Route::post('/conversations/{conversation}/messages', [MessageController::class, 'store'])->middleware('throttle:messages');
    Route::get('/stars', [MessageController::class, 'starred']);
    Route::post('/messages/{message}/star', [MessageController::class, 'star']);
    Route::delete('/messages/{message}/star', [MessageController::class, 'unstar']);
    Route::post('/messages/{message}/forward', [MessageController::class, 'forward'])->middleware('throttle:messages');

    Route::get('/search', SearchController::class)->middleware('throttle:search');
    Route::post('/push', [PushController::class, 'store']);
    Route::delete('/push', [PushController::class, 'destroy']);
    Route::post('/demo/reply', [DemoController::class, 'reply'])->middleware('throttle:messages');

    Route::get('/messages/{message}', [MessageController::class, 'show']);
    Route::patch('/messages/{message}', [MessageController::class, 'update']);
    Route::delete('/messages/{message}', [MessageController::class, 'destroy']);
    Route::post('/messages/{message}/reactions', [MessageController::class, 'react'])->middleware('throttle:messages');

    Route::get('/attachments/{attachment}', [AttachmentController::class, 'show']);
});
