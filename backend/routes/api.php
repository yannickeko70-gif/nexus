<?php

use App\Http\Controllers\AttachmentController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ConversationController;
use App\Http\Controllers\MemberController;
use App\Http\Controllers\MessageController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:register');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/user', [ProfileController::class, 'show']);
    Route::patch('/user', [ProfileController::class, 'update']);
    Route::post('/user/avatar', [ProfileController::class, 'updateAvatar']);
    Route::put('/user/password', [ProfileController::class, 'updatePassword'])->middleware('throttle:login');

    Route::get('/users', [UserController::class, 'index'])->middleware('throttle:search');
    Route::get('/users/{user}/avatar', [UserController::class, 'avatar']);

    Route::apiResource('conversations', ConversationController::class)->except('destroy');
    Route::post('/conversations/{conversation}/read', [ConversationController::class, 'read']);
    Route::post('/conversations/{conversation}/members', [MemberController::class, 'store']);
    Route::patch('/conversations/{conversation}/members/{user}', [MemberController::class, 'update'])->withoutScopedBindings();
    Route::delete('/conversations/{conversation}/members/{user}', [MemberController::class, 'destroy'])->withoutScopedBindings();

    Route::get('/conversations/{conversation}/messages', [MessageController::class, 'index']);
    Route::post('/conversations/{conversation}/messages', [MessageController::class, 'store'])->middleware('throttle:messages');
    Route::get('/messages/{message}', [MessageController::class, 'show']);
    Route::patch('/messages/{message}', [MessageController::class, 'update']);
    Route::delete('/messages/{message}', [MessageController::class, 'destroy']);
    Route::post('/messages/{message}/reactions', [MessageController::class, 'react'])->middleware('throttle:messages');

    Route::get('/attachments/{attachment}', [AttachmentController::class, 'show']);
});
