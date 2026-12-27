CREATE TABLE "EpsTest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "setId" TEXT NOT NULL,
    "setTitle" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'GENERATING',
    "requestId" TEXT NOT NULL,
    "targetCardIds" JSONB NOT NULL,
    "priorCounts" JSONB NOT NULL,
    "forcedRepeats" INTEGER NOT NULL DEFAULT 0,
    "questions" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "EpsTest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EpsAttempt" (
    "id" TEXT NOT NULL,
    "testId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "results" JSONB NOT NULL,
    "correct" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EpsAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EpsTest_userId_setId_seq_key" ON "EpsTest"("userId", "setId", "seq");
CREATE UNIQUE INDEX "EpsTest_userId_requestId_key" ON "EpsTest"("userId", "requestId");
CREATE INDEX "EpsAttempt_testId_idx" ON "EpsAttempt"("testId");
CREATE INDEX "EpsAttempt_userId_createdAt_idx" ON "EpsAttempt"("userId", "createdAt");

ALTER TABLE "EpsTest" ADD CONSTRAINT "EpsTest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EpsAttempt" ADD CONSTRAINT "EpsAttempt_testId_fkey" FOREIGN KEY ("testId") REFERENCES "EpsTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
