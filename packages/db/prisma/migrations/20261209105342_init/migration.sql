-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyWikiPage" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sections" JSONB NOT NULL,
    "images" TEXT[],
    "date" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyWikiPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameResult" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "dailyWikiPageId" INTEGER NOT NULL,
    "guessCount" INTEGER NOT NULL,
    "hintsUsed" INTEGER NOT NULL DEFAULT 0,
    "won" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameState" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "dailyWikiPageId" INTEGER NOT NULL,
    "guesses" JSONB NOT NULL,
    "revealed" JSONB NOT NULL,
    "hints" JSONB NOT NULL DEFAULT '{}',
    "revealedImages" JSONB NOT NULL DEFAULT '[]',
    "won" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoopLobby" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "maxPlayers" INTEGER NOT NULL DEFAULT 4,
    "wikiTitle" TEXT,
    "wikiSections" JSONB,
    "wikiImages" TEXT[],
    "wikiUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoopLobby_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoopPlayer" (
    "id" SERIAL NOT NULL,
    "lobbyId" INTEGER NOT NULL,
    "userId" TEXT,
    "displayName" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "isLeader" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoopPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoopGuess" (
    "id" SERIAL NOT NULL,
    "lobbyId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "word" TEXT NOT NULL,
    "found" BOOLEAN NOT NULL,
    "match" TEXT,
    "occurrences" INTEGER NOT NULL DEFAULT 0,
    "temperature" DOUBLE PRECISION,
    "positions" JSONB NOT NULL DEFAULT '[]',
    "nearby" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoopGuess_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_token_key" ON "Session"("token");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "Account"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Account_providerId_accountId_key" ON "Account"("providerId", "accountId");

-- CreateIndex
CREATE INDEX "Verification_identifier_idx" ON "Verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "DailyWikiPage_date_key" ON "DailyWikiPage"("date");

-- CreateIndex
CREATE INDEX "GameResult_dailyWikiPageId_createdAt_idx" ON "GameResult"("dailyWikiPageId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "GameResult_userId_dailyWikiPageId_key" ON "GameResult"("userId", "dailyWikiPageId");

-- CreateIndex
CREATE UNIQUE INDEX "GameState_userId_dailyWikiPageId_key" ON "GameState"("userId", "dailyWikiPageId");

-- CreateIndex
CREATE UNIQUE INDEX "CoopLobby_code_key" ON "CoopLobby"("code");

-- CreateIndex
CREATE INDEX "CoopLobby_updatedAt_idx" ON "CoopLobby"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CoopPlayer_token_key" ON "CoopPlayer"("token");

-- CreateIndex
CREATE INDEX "CoopPlayer_lobbyId_idx" ON "CoopPlayer"("lobbyId");

-- CreateIndex
CREATE UNIQUE INDEX "CoopGuess_lobbyId_word_key" ON "CoopGuess"("lobbyId", "word");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameResult" ADD CONSTRAINT "GameResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameResult" ADD CONSTRAINT "GameResult_dailyWikiPageId_fkey" FOREIGN KEY ("dailyWikiPageId") REFERENCES "DailyWikiPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameState" ADD CONSTRAINT "GameState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameState" ADD CONSTRAINT "GameState_dailyWikiPageId_fkey" FOREIGN KEY ("dailyWikiPageId") REFERENCES "DailyWikiPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoopPlayer" ADD CONSTRAINT "CoopPlayer_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "CoopLobby"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoopPlayer" ADD CONSTRAINT "CoopPlayer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoopGuess" ADD CONSTRAINT "CoopGuess_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "CoopLobby"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoopGuess" ADD CONSTRAINT "CoopGuess_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "CoopPlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
