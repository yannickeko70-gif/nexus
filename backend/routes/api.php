<?php

use App\Http\Controllers\AttachmentController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ConversationController;
use App\Http\Controllers\DemoController;
use App\Http\Controllers\MemberController;
use App\Http\Controllers\MessageController;
use App\Http\Controllers\PasswordController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\PushController;
use App\Http\Controllers\SearchController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:register');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');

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
