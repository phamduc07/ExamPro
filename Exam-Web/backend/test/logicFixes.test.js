import { test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import {
  generateAttemptBlueprint,
  DISPLAY_OPTION_KEYS,
} from "../src/utils/examBlueprint.js";
import {
  signAdminOtpChallengeToken,
  verifyAdminChallenge,
  OTP_EXPIRE_MINUTES,
  OTP_COOLDOWN_SECONDS,
  ADMIN_CHALLENGE_EXPIRE_MINUTES,
} from "../src/services/otpService.js";

test("generateAttemptBlueprint: tôn trọng cờ shuffle_questions=0 và shuffle_options=0, dùng đúng danh sách câu chọn tay", async () => {
  let queriedWholeBank = false;
  const fakeDb = {
    async query() {
      queriedWholeBank = true;
      return [
        [
          { id: 101, difficulty: "EASY" },
          { id: 102, difficulty: "MEDIUM" },
          { id: 103, difficulty: "HARD" },
          { id: 104, difficulty: "EASY" },
        ],
      ];
    },
  };

  const manualQuestions = [
    { id: 30, difficulty: "HARD", order_index: 1 },
    { id: 10, difficulty: "EASY", order_index: 2 },
    { id: 20, difficulty: "MEDIUM", order_index: 3 },
  ];

  const bp = await generateAttemptBlueprint(
    fakeDb,
    {
      subject_id: 1,
      easy_count: 0,
      medium_count: 0,
      hard_count: 0,
      shuffle_questions: 0,
      shuffle_options: 0,
    },
    manualQuestions
  );

  assert.equal(queriedWholeBank, false);
  assert.deepEqual(
    bp.items.map((it) => it.questionId),
    [30, 10, 20]
  );
  for (const item of bp.items) {
    assert.deepEqual(item.optionOrder, DISPLAY_OPTION_KEYS);
  }
});

test("generateAttemptBlueprint: chế độ ma trận động vẫn bốc ngẫu nhiên từ ngân hàng theo số lượng Dễ/TB/Khó", async () => {
  const fakeDb = {
    async query() {
      return [
        [
          { id: 1, difficulty: "EASY" },
          { id: 2, difficulty: "EASY" },
          { id: 3, difficulty: "EASY" },
          { id: 4, difficulty: "MEDIUM" },
          { id: 5, difficulty: "MEDIUM" },
          { id: 6, difficulty: "HARD" },
        ],
      ];
    },
  };

  const bp = await generateAttemptBlueprint(
    fakeDb,
    {
      subject_id: 1,
      easy_count: 2,
      medium_count: 1,
      hard_count: 1,
      shuffle_questions: 1,
      shuffle_options: 0,
    },
    []
  );

  assert.equal(bp.items.length, 4);
  for (const item of bp.items) {
    assert.deepEqual(item.optionOrder, DISPLAY_OPTION_KEYS);
  }
});

test("generateAttemptBlueprint: khi có danh sách exam_questions chỉ định, ưu tiên dùng đúng exam_questions thay vì bốc toàn ngân hàng", async () => {
  let queriedWholeBank = false;
  const fakeDb = {
    async query() {
      queriedWholeBank = true;
      return [[{ id: 999, difficulty: "EASY" }]];
    },
  };

  const manualQuestions = [
    { id: 41, difficulty: "EASY", order_index: 1 },
    { id: 42, difficulty: "MEDIUM", order_index: 2 },
  ];

  const bp = await generateAttemptBlueprint(
    fakeDb,
    {
      subject_id: 1,
      easy_count: 1,
      medium_count: 1,
      hard_count: 0,
      shuffle_questions: 0,
      shuffle_options: 0,
    },
    manualQuestions
  );

  assert.equal(queriedWholeBank, false);
  assert.deepEqual(
    bp.items.map((it) => it.questionId),
    [41, 42]
  );
});

test("signAdminOtpChallengeToken có thời hạn 10 phút (> OTP 5 phút và cooldown 60s) để Admin bấm Gửi lại OTP hợp lệ", () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "unit_test_secret_key";
  const token = signAdminOtpChallengeToken({ id: 1, email: "admin@ptit.edu.vn" });
  const decoded = verifyAdminChallenge(token);
  assert.ok(decoded);
  assert.equal(decoded.purpose, "ADMIN_LOGIN_OTP");
  assert.equal(OTP_EXPIRE_MINUTES, 5);
  assert.equal(OTP_COOLDOWN_SECONDS, 60);
  assert.equal(ADMIN_CHALLENGE_EXPIRE_MINUTES, 10);
  const ttlSeconds = decoded.exp - decoded.iat;
  assert.equal(ttlSeconds, 600);
  assert.ok(ttlSeconds > OTP_EXPIRE_MINUTES * 60);
  assert.ok(ttlSeconds > OTP_COOLDOWN_SECONDS);
  assert.ok(jwt.decode(token));
});
