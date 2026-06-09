const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'leetcode.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  console.log('🔧 Initializing database...');

  // 1. 创建题目表（新增 tags 字段）
  db.run(`CREATE TABLE IF NOT EXISTS problems (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    difficulty TEXT,
    tags TEXT DEFAULT '',
    examples_json TEXT,
    constraints_json TEXT,
    initial_code TEXT,
    follow_up TEXT,
    position_x REAL DEFAULT 0,
    position_y REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 兼容旧库：如果 tags 列不存在则添加
  db.run(`ALTER TABLE problems ADD COLUMN tags TEXT DEFAULT ''`, () => {});
  // 兼容旧库：添加 question_id 列（LeetCode 真实题号）
  db.run(`ALTER TABLE problems ADD COLUMN question_id INTEGER`, () => {});

  // 2. 创建题目依赖关系表
  db.run(`CREATE TABLE IF NOT EXISTS problem_dependencies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    problem_id INTEGER NOT NULL,
    prerequisite_id INTEGER NOT NULL,
    FOREIGN KEY (problem_id) REFERENCES problems(id),
    FOREIGN KEY (prerequisite_id) REFERENCES problems(id),
    UNIQUE(problem_id, prerequisite_id)
  )`);

  // 3. 创建用户进度表
  db.run(`CREATE TABLE IF NOT EXISTS user_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    problem_id INTEGER NOT NULL,
    status TEXT DEFAULT 'locked' CHECK(status IN ('locked', 'unlocked', 'solved')),
    completed_at DATETIME,
    attempts INTEGER DEFAULT 0,
    FOREIGN KEY (problem_id) REFERENCES problems(id),
    UNIQUE(problem_id)
  )`);

  // 4. 创建Hint表
  db.run(`CREATE TABLE IF NOT EXISTS problem_hints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    problem_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    FOREIGN KEY (problem_id) REFERENCES problems(id)
  )`);

  // 5. 创建Hint进度表
  db.run(`CREATE TABLE IF NOT EXISTS hint_progress (
    problem_id INTEGER PRIMARY KEY,
    hint_index INTEGER DEFAULT -1,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (problem_id) REFERENCES problems(id)
  )`);

  // 6. 创建提交记录表
  db.run(`CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER DEFAULT 1,
    problem_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    language TEXT NOT NULL,
    status TEXT NOT NULL,
    runtime_ms INTEGER,
    memory_kb INTEGER,
    error_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (problem_id) REFERENCES problems(id)
  )`);

  // 7. 笔记表
  db.run(`CREATE TABLE IF NOT EXISTS problem_notes (
    problem_id INTEGER PRIMARY KEY,
    content TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 8. 最佳用时表
  db.run(`CREATE TABLE IF NOT EXISTS problem_best_times (
    problem_id INTEGER PRIMARY KEY,
    best_seconds INTEGER NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 9. 用户配置表（含邮件提醒配置）
  db.run(`CREATE TABLE IF NOT EXISTS user_settings (
    id INTEGER PRIMARY KEY DEFAULT 1,
    nickname TEXT DEFAULT 'Player 1',
    avatar TEXT DEFAULT '🧑‍💻',
    grind_duration_minutes INTEGER DEFAULT 300,
    pomodoro_work_minutes INTEGER DEFAULT 25,
    pomodoro_break_minutes INTEGER DEFAULT 5,
    email TEXT DEFAULT '',
    smtp_auth_code TEXT DEFAULT '',
    reminder_enabled INTEGER DEFAULT 0,
    reminder_hour INTEGER DEFAULT 9,
    reminder_minute INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  // 兼容旧库：新字段不存在时自动添加
  db.run(`ALTER TABLE user_settings ADD COLUMN email TEXT DEFAULT ''`, () => {});
  db.run(`ALTER TABLE user_settings ADD COLUMN smtp_auth_code TEXT DEFAULT ''`, () => {});
  db.run(`ALTER TABLE user_settings ADD COLUMN reminder_enabled INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE user_settings ADD COLUMN reminder_hour INTEGER DEFAULT 9`, () => {});
  db.run(`ALTER TABLE user_settings ADD COLUMN reminder_minute INTEGER DEFAULT 0`, () => {});
  db.run(`INSERT OR IGNORE INTO user_settings (id) VALUES (1)`);

  // 10. 错题记录表（新增）
  db.run(`CREATE TABLE IF NOT EXISTS wrong_problems (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    problem_id INTEGER NOT NULL,
    submission_id INTEGER,
    error_type TEXT DEFAULT 'Wrong Answer',
    error_detail TEXT,
    retry_count INTEGER DEFAULT 0,
    last_retry_at DATETIME,
    resolved INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (problem_id) REFERENCES problems(id),
    FOREIGN KEY (submission_id) REFERENCES submissions(id)
  )`);

  // ============================================================
  // 插入题目数据（50题，按tag分类）
  // Tags: 数组/哈希表/双指针/滑动窗口/链表/二叉树/动态规划/回溯/二分查找/栈/队列/贪心/图/前缀和
  // ============================================================
  console.log('📝 Inserting problems...');

  const problems = [
    // ══════════════════════════════════════════════
    // TAG: 哈希表
    // ══════════════════════════════════════════════
    {
      id: 1, slug: 'two-sum', title: '两数之和', difficulty: '简单',
      tags: '哈希表,数组', qid: 1,
      description: `给定一个整数数组 nums 和一个整数目标值 target，请你在该数组中找出和为目标值 target 的那两个整数，并返回它们的数组下标。\n\n你可以假设每种输入只会对应一个答案，并且你不能使用两次相同的元素。\n\n你可以按任意顺序返回答案。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [2,7,11,15], target = 9', output: '[0,1]', explanation: '因为 nums[0] + nums[1] == 9，返回 [0, 1]。' },
        { label: 'Example 2:', input: 'nums = [3,2,4], target = 6', output: '[1,2]' },
        { label: 'Example 3:', input: 'nums = [3,3], target = 6', output: '[0,1]' },
      ]),
      constraints: JSON.stringify(['2 <= nums.length <= 10^4', '-10^9 <= nums[i] <= 10^9', '-10^9 <= target <= 10^9', '只会存在一个有效答案']),
      initial_code: 'class Solution:\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        pass',
      follow_up: '你可以想出一个时间复杂度小于 O(n²) 的算法吗？', x: 100, y: 50,
    },
    {
      id: 2, slug: 'contains-duplicate', title: '存在重复元素', difficulty: '简单',
      tags: '哈希表,数组,排序', qid: 217,
      description: `给你一个整数数组 nums 。如果任一值在数组中出现至少两次，返回 true；如果数组中每个元素互不相同，返回 false。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [1,2,3,1]', output: 'true' },
        { label: 'Example 2:', input: 'nums = [1,2,3,4]', output: 'false' },
        { label: 'Example 3:', input: 'nums = [1,1,1,3,3,4,3,2,4,2]', output: 'true' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 10^5', '-10^9 <= nums[i] <= 10^9']),
      initial_code: 'class Solution:\n    def containsDuplicate(self, nums: List[int]) -> bool:\n        pass',
      follow_up: null, x: 400, y: 50,
    },
    {
      id: 4, slug: 'valid-anagram', title: '有效的字母异位词', difficulty: '简单',
      tags: '哈希表,字符串,排序', qid: 242,
      description: `给定两个字符串 s 和 t，编写一个函数来判断 t 是否是 s 的字母异位词。\n\n注意：若 s 和 t 中每个字符出现的次数都相同，则称 s 和 t 互为字母异位词。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 's = "anagram", t = "nagaram"', output: 'true' },
        { label: 'Example 2:', input: 's = "rat", t = "car"', output: 'false' },
      ]),
      constraints: JSON.stringify(['1 <= s.length, t.length <= 5 * 10^4', 's 和 t 仅包含小写字母']),
      initial_code: 'class Solution:\n    def isAnagram(self, s: str, t: str) -> bool:\n        pass',
      follow_up: '如果输入字符串包含 unicode 字符怎么办？', x: 100, y: 220,
    },
    {
      id: 16, slug: 'group-anagrams', title: '字母异位词分组', difficulty: '中等',
      tags: '哈希表,字符串,排序', qid: 49,
      description: `给你一个字符串数组，请你将字母异位词组合在一起。可以按任意顺序返回结果列表。\n\n字母异位词是由重新排列源单词的所有字母得到的一个新单词。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'strs = ["eat","tea","tan","ate","nat","bat"]', output: '[["bat"],["nat","tan"],["ate","eat","tea"]]' },
        { label: 'Example 2:', input: 'strs = [""]', output: '[[""]]' },
        { label: 'Example 3:', input: 'strs = ["a"]', output: '[["a"]]' },
      ]),
      constraints: JSON.stringify(['1 <= strs.length <= 10^4', '0 <= strs[i].length <= 100', 'strs[i] 仅包含小写字母']),
      initial_code: 'class Solution:\n    def groupAnagrams(self, strs: List[str]) -> List[List[str]]:\n        pass',
      follow_up: null, x: 400, y: 220,
    },
    {
      id: 17, slug: 'top-k-frequent-elements', title: '前 K 个高频元素', difficulty: '中等',
      tags: '哈希表,数组,堆', qid: 347,
      description: `给你一个整数数组 nums 和一个整数 k，请你返回其中出现频率前 k 高的元素。你可以按任意顺序返回答案。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [1,1,1,2,2,3], k = 2', output: '[1,2]' },
        { label: 'Example 2:', input: 'nums = [1], k = 1', output: '[1]' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 10^5', '-10^4 <= nums[i] <= 10^4', 'k 的取值范围是 [1, 数组中不相同的元素的个数]', '题目数据保证答案唯一，换句话说，数组中前 k 个高频元素的集合是唯一的']),
      initial_code: 'class Solution:\n    def topKFrequent(self, nums: List[int], k: int) -> List[int]:\n        pass',
      follow_up: '你所设计算法的时间复杂度必须优于 O(n log n)，其中 n 是数组大小。', x: 700, y: 220,
    },

    // ══════════════════════════════════════════════
    // TAG: 双指针
    // ══════════════════════════════════════════════
    {
      id: 5, slug: 'two-sum-ii-input-array-is-sorted', title: '两数之和 II - 输入有序数组', difficulty: '中等',
      tags: '双指针,数组,二分查找', qid: 167,
      description: `给你一个下标从 1 开始的整数数组 numbers，该数组已按非递减顺序排列，请你从数组中找出满足相加之和等于目标数 target 的两个数。\n\n以长度为 2 的整数数组 [index1, index2] 的形式返回这两个整数的下标 index1 和 index2。\n\n你所设计的解决方案必须只使用常量级的额外空间。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'numbers = [2,7,11,15], target = 9', output: '[1,2]' },
        { label: 'Example 2:', input: 'numbers = [2,3,4], target = 6', output: '[1,3]' },
      ]),
      constraints: JSON.stringify(['2 <= numbers.length <= 3 * 10^4', '-1000 <= numbers[i] <= 1000', '数组已按非递减顺序排列']),
      initial_code: 'class Solution:\n    def twoSum(self, numbers: List[int], target: int) -> List[int]:\n        pass',
      follow_up: null, x: 100, y: 400,
    },
    {
      id: 18, slug: 'three-sum', title: '三数之和', difficulty: '中等',
      tags: '双指针,数组,排序', qid: 15,
      description: `给你一个整数数组 nums，判断是否存在三元组 [nums[i], nums[j], nums[k]] 满足 i != j、i != k 且 j != k，同时还满足 nums[i] + nums[j] + nums[k] == 0。请你返回所有和为 0 且不重复的三元组。\n\n注意：答案中不可以包含重复的三元组。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [-1,0,1,2,-1,-4]', output: '[[-1,-1,2],[-1,0,1]]' },
        { label: 'Example 2:', input: 'nums = [0,1,1]', output: '[]' },
        { label: 'Example 3:', input: 'nums = [0,0,0]', output: '[[0,0,0]]' },
      ]),
      constraints: JSON.stringify(['3 <= nums.length <= 3000', '-10^5 <= nums[i] <= 10^5']),
      initial_code: 'class Solution:\n    def threeSum(self, nums: List[int]) -> List[List[int]]:\n        pass',
      follow_up: null, x: 400, y: 400,
    },
    {
      id: 19, slug: 'container-with-most-water', title: '盛最多水的容器', difficulty: '中等',
      tags: '双指针,数组,贪心', qid: 11,
      description: `给定一个长度为 n 的整数数组 height 。有 n 条垂线，第 i 条线的两个端点是 (i, 0) 和 (i, height[i])。\n\n找出其中的两条线，使得它们与 x 轴共同构成的容器可以容纳最多的水。\n\n返回容器可以储存的最大水量。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'height = [1,8,6,2,5,4,8,3,7]', output: '49', explanation: '图中垂直线代表输入数组 [1,8,6,2,5,4,8,3,7]。在此情况下，容器能够容纳水（表示为蓝色部分）的最大值为 49。' },
        { label: 'Example 2:', input: 'height = [1,1]', output: '1' },
      ]),
      constraints: JSON.stringify(['n == height.length', '2 <= n <= 10^5', '0 <= height[i] <= 10^4']),
      initial_code: 'class Solution:\n    def maxArea(self, height: List[int]) -> int:\n        pass',
      follow_up: null, x: 700, y: 400,
    },
    {
      id: 20, slug: 'trapping-rain-water', title: '接雨水', difficulty: '困难',
      tags: '双指针,数组,动态规划,栈', qid: 42,
      description: `给定 n 个非负整数表示每个宽度为 1 的柱子的高度图，计算按此排列的柱子，下雨之后能接多少雨水。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]', output: '6', explanation: '上面是由数组 [0,1,0,2,1,0,1,3,2,1,2,1] 表示的高度图，在这种情况下，可以接 6 个单位的雨水（蓝色部分表示雨水）。' },
        { label: 'Example 2:', input: 'height = [4,2,0,3,2,5]', output: '9' },
      ]),
      constraints: JSON.stringify(['n == height.length', '1 <= n <= 2 * 10^4', '0 <= height[i] <= 10^5']),
      initial_code: 'class Solution:\n    def trap(self, height: List[int]) -> int:\n        pass',
      follow_up: null, x: 100, y: 600,
    },

    // ══════════════════════════════════════════════
    // TAG: 滑动窗口
    // ══════════════════════════════════════════════
    {
      id: 6, slug: 'longest-substring-without-repeating-characters', title: '无重复字符的最长子串', difficulty: '中等',
      tags: '滑动窗口,哈希表,字符串', qid: 3,
      description: `给定一个字符串 s，请你找出其中不含有重复字符的最长子串的长度。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 's = "abcabcbb"', output: '3' },
        { label: 'Example 2:', input: 's = "bbbbb"', output: '1' },
        { label: 'Example 3:', input: 's = "pwwkew"', output: '3' },
      ]),
      constraints: JSON.stringify(['0 <= s.length <= 5 * 10^4', 's 由英文字母、数字、符号和空格组成']),
      initial_code: 'class Solution:\n    def lengthOfLongestSubstring(self, s: str) -> int:\n        pass',
      follow_up: null, x: 400, y: 600,
    },
    {
      id: 21, slug: 'minimum-window-substring', title: '最小覆盖子串', difficulty: '困难',
      tags: '滑动窗口,哈希表,字符串', qid: 76,
      description: `给你一个字符串 s 、一个字符串 t。返回 s 中涵盖 t 所有字符的最小子串。如果 s 中不存在涵盖 t 所有字符的子串，则返回空字符串 ""。\n\n注意：对于 t 中重复字符，我们寻找的子字符串中该字符数量必须不少于 t 中该字符数量。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 's = "ADOBECODEBANC", t = "ABC"', output: '"BANC"', explanation: '最小覆盖子串 "BANC" 包含来自字符串 t 的 \'A\'、\'B\' 和 \'C\'。' },
        { label: 'Example 2:', input: 's = "a", t = "a"', output: '"a"' },
        { label: 'Example 3:', input: 's = "a", t = "aa"', output: '""' },
      ]),
      constraints: JSON.stringify(['1 <= s.length, t.length <= 10^5', 's 和 t 由英文字母组成']),
      initial_code: 'class Solution:\n    def minWindow(self, s: str, t: str) -> str:\n        pass',
      follow_up: '你能设计一个在 O(m+n) 时间内解决此问题的算法吗？', x: 700, y: 600,
    },
    {
      id: 22, slug: 'permutation-in-string', title: '字符串的排列', difficulty: '中等',
      tags: '滑动窗口,哈希表,字符串', qid: 567,
      description: `给你两个字符串 s1 和 s2，写一个函数来判断 s2 是否包含 s1 的排列。如果是，返回 true；否则，返回 false。\n\n换句话说，s1 的排列之一是 s2 的子串。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 's1 = "ab", s2 = "eidbaooo"', output: 'true', explanation: 's2 包含 s1 的排列之一 ("ba").' },
        { label: 'Example 2:', input: 's1 = "ab", s2 = "eidboaoo"', output: 'false' },
      ]),
      constraints: JSON.stringify(['1 <= s1.length, s2.length <= 10^4', 's1 和 s2 仅包含小写字母']),
      initial_code: 'class Solution:\n    def checkInclusion(self, s1: str, s2: str) -> bool:\n        pass',
      follow_up: null, x: 100, y: 800,
    },

    // ══════════════════════════════════════════════
    // TAG: 前缀和
    // ══════════════════════════════════════════════
    {
      id: 3, slug: 'best-time-to-buy-and-sell-stock', title: '买卖股票的最佳时机', difficulty: '简单',
      tags: '数组,动态规划,贪心', qid: 121,
      description: `给定一个数组 prices，它的第 i 个元素 prices[i] 表示一支给定股票第 i 天的价格。\n\n你只能选择某一天买入这只股票，并选择在未来的某一个不同的日子卖出该股票。设计一个算法来计算你所能获取的最大利润。\n\n返回你可以从这笔交易中获取的最大利润。如果你不能获取任何利润，返回 0。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'prices = [7,1,5,3,6,4]', output: '5', explanation: '在第 2 天（股票价格 = 1）的时候买入，在第 5 天（股票价格 = 6）的时候卖出，最大利润 = 6-1 = 5。' },
        { label: 'Example 2:', input: 'prices = [7,6,4,3,1]', output: '0' },
      ]),
      constraints: JSON.stringify(['1 <= prices.length <= 10^5', '0 <= prices[i] <= 10^4']),
      initial_code: 'class Solution:\n    def maxProfit(self, prices: List[int]) -> int:\n        pass',
      follow_up: null, x: 700, y: 50,
    },
    {
      id: 23, slug: 'product-of-array-except-self', title: '除自身以外数组的乘积', difficulty: '中等',
      tags: '前缀和,数组', qid: 238,
      description: `给你一个整数数组 nums，返回数组 answer，其中 answer[i] 等于 nums 中除 nums[i] 之外其余各元素的乘积。\n\n题目数据保证数组 nums之中任意元素的全部前缀元素和后缀的乘积都在 32 位整数范围内。\n\n请不要使用除法，且在 O(n) 时间复杂度内完成此题。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [1,2,3,4]', output: '[24,12,8,6]' },
        { label: 'Example 2:', input: 'nums = [-1,1,0,-3,3]', output: '[0,0,9,0,0]' },
      ]),
      constraints: JSON.stringify(['2 <= nums.length <= 10^5', '-30 <= nums[i] <= 30']),
      initial_code: 'class Solution:\n    def productExceptSelf(self, nums: List[int]) -> List[int]:\n        pass',
      follow_up: '你可以在 O(1) 的额外空间复杂度内完成这个题目吗？', x: 400, y: 800,
    },
    {
      id: 24, slug: 'subarray-sum-equals-k', title: '和为 K 的子数组', difficulty: '中等',
      tags: '前缀和,哈希表,数组', qid: 560,
      description: `给你一个整数数组 nums 和一个整数 k，请你统计并返回该数组中和为 k 的子数组的个数。\n\n子数组是数组中元素的连续非空序列。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [1,1,1], k = 2', output: '2' },
        { label: 'Example 2:', input: 'nums = [1,2,3], k = 3', output: '2' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 2 * 10^4', '-1000 <= nums[i] <= 1000', '-10^7 <= k <= 10^7']),
      initial_code: 'class Solution:\n    def subarraySum(self, nums: List[int], k: int) -> int:\n        pass',
      follow_up: null, x: 700, y: 800,
    },

    // ══════════════════════════════════════════════
    // TAG: 链表
    // ══════════════════════════════════════════════
    {
      id: 7, slug: 'reverse-linked-list', title: '反转链表', difficulty: '简单',
      tags: '链表,递归', qid: 206,
      description: `给你单链表的头节点 head，请你反转链表，并返回反转后的链表。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'head = [1,2,3,4,5]', output: '[5,4,3,2,1]' },
        { label: 'Example 2:', input: 'head = [1,2]', output: '[2,1]' },
        { label: 'Example 3:', input: 'head = []', output: '[]' },
      ]),
      constraints: JSON.stringify(['链表中节点的数目范围是 [0, 5000]', '-5000 <= Node.val <= 5000']),
      initial_code: 'class Solution:\n    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        pass',
      follow_up: '链表可以选用迭代或递归方式完成反转。你能否用两种方法解决这道题？', x: 100, y: 1000,
    },
    {
      id: 8, slug: 'linked-list-cycle', title: '环形链表', difficulty: '简单',
      tags: '链表,双指针', qid: 141,
      description: `给你一个链表的头节点 head，判断链表中是否有环。\n\n如果链表中有某个节点，可以通过连续跟踪 next 指针再次到达，则链表中存在环。\n\n如果链表中存在环，则返回 true。否则，返回 false。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'head = [3,2,0,-4], pos = 1', output: 'true', explanation: '链表中有一个环，其尾部连接到第二个节点。' },
        { label: 'Example 2:', input: 'head = [1,2], pos = 0', output: 'true' },
        { label: 'Example 3:', input: 'head = [1], pos = -1', output: 'false' },
      ]),
      constraints: JSON.stringify(['链表中节点的数目范围是 [0, 10^4]', '-10^5 <= Node.val <= 10^5']),
      initial_code: 'class Solution:\n    def hasCycle(self, head: Optional[ListNode]) -> bool:\n        pass',
      follow_up: '你能用 O(1)（即，常量）内存解决此问题吗？', x: 400, y: 1000,
    },
    {
      id: 9, slug: 'merge-two-sorted-lists', title: '合并两个有序链表', difficulty: '简单',
      tags: '链表,递归', qid: 21,
      description: `将两个升序链表合并为一个新的升序链表并返回。新链表是通过拼接给定的两个链表的所有节点组成的。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'list1 = [1,2,4], list2 = [1,3,4]', output: '[1,1,2,3,4,4]' },
        { label: 'Example 2:', input: 'list1 = [], list2 = []', output: '[]' },
        { label: 'Example 3:', input: 'list1 = [], list2 = [0]', output: '[0]' },
      ]),
      constraints: JSON.stringify(['两个链表的节点数目范围是 [0, 50]', '-100 <= Node.val <= 100']),
      initial_code: 'class Solution:\n    def mergeTwoLists(self, list1: Optional[ListNode], list2: Optional[ListNode]) -> Optional[ListNode]:\n        pass',
      follow_up: null, x: 700, y: 1000,
    },
    {
      id: 25, slug: 'reorder-list', title: '重排链表', difficulty: '中等',
      tags: '链表,双指针,递归', qid: 143,
      description: `给定一个单链表 L 的头节点 head，单链表 L 表示为：L0 → L1 → … → Ln-1 → Ln\n\n请你将其重新排列后变为：L0 → Ln → L1 → Ln-1 → L2 → Ln-2 → …\n\n不能只是单纯的改变节点内部的值，而是需要实际的进行节点交换。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'head = [1,2,3,4]', output: '[1,4,2,3]' },
        { label: 'Example 2:', input: 'head = [1,2,3,4,5]', output: '[1,5,2,4,3]' },
      ]),
      constraints: JSON.stringify(['链表的长度范围为 [1, 5 * 10^4]', '1 <= node.val <= 1000']),
      initial_code: 'class Solution:\n    def reorderList(self, head: Optional[ListNode]) -> None:\n        pass',
      follow_up: null, x: 100, y: 1200,
    },
    {
      id: 26, slug: 'remove-nth-node-from-end-of-list', title: '删除链表的倒数第 N 个结点', difficulty: '中等',
      tags: '链表,双指针', qid: 19,
      description: `给你一个链表，删除链表的倒数第 n 个结点，并且返回链表的头结点。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'head = [1,2,3,4,5], n = 2', output: '[1,2,3,5]' },
        { label: 'Example 2:', input: 'head = [1], n = 1', output: '[]' },
        { label: 'Example 3:', input: 'head = [1,2], n = 1', output: '[1]' },
      ]),
      constraints: JSON.stringify(['链表中结点的数目为 sz', '1 <= sz <= 30', '0 <= Node.val <= 100', '1 <= n <= sz']),
      initial_code: 'class Solution:\n    def removeNthFromEnd(self, head: Optional[ListNode], n: int) -> Optional[ListNode]:\n        pass',
      follow_up: '你能尝试使用一趟扫描实现吗？', x: 400, y: 1200,
    },
    {
      id: 27, slug: 'merge-k-sorted-lists', title: '合并 K 个升序链表', difficulty: '困难',
      tags: '链表,堆,分治', qid: 23,
      description: `给你一个链表数组，每个链表都已经按升序排列。\n\n请你将所有链表合并到一个升序链表中，返回合并后的链表。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'lists = [[1,4,5],[1,3,4],[2,6]]', output: '[1,1,2,3,4,4,5,6]' },
        { label: 'Example 2:', input: 'lists = []', output: '[]' },
        { label: 'Example 3:', input: 'lists = [[]]', output: '[]' },
      ]),
      constraints: JSON.stringify(['k == lists.length', '0 <= k <= 10^4', '0 <= lists[i].length <= 500']),
      initial_code: 'class Solution:\n    def mergeKLists(self, lists: List[Optional[ListNode]]) -> Optional[ListNode]:\n        pass',
      follow_up: null, x: 700, y: 1200,
    },

    // ══════════════════════════════════════════════
    // TAG: 二叉树
    // ══════════════════════════════════════════════
    {
      id: 10, slug: 'invert-binary-tree', title: '翻转二叉树', difficulty: '简单',
      tags: '二叉树,深度优先搜索,广度优先搜索', qid: 226,
      description: `给你一棵二叉树的根节点 root，翻转这棵二叉树，并返回其根节点。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'root = [4,2,7,1,3,6,9]', output: '[4,7,2,9,6,3,1]' },
        { label: 'Example 2:', input: 'root = [2,1,3]', output: '[2,3,1]' },
        { label: 'Example 3:', input: 'root = []', output: '[]' },
      ]),
      constraints: JSON.stringify(['树中节点数目范围在 [0, 100] 内', '-100 <= Node.val <= 100']),
      initial_code: 'class Solution:\n    def invertTree(self, root: Optional[TreeNode]) -> Optional[TreeNode]:\n        pass',
      follow_up: null, x: 100, y: 1400,
    },
    {
      id: 11, slug: 'maximum-depth-of-binary-tree', title: '二叉树的最大深度', difficulty: '简单',
      tags: '二叉树,深度优先搜索,广度优先搜索', qid: 104,
      description: `给定一个二叉树 root，返回其最大深度。\n\n二叉树的最大深度是指从根节点到最远叶子节点的最长路径上的节点数。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'root = [3,9,20,null,null,15,7]', output: '3' },
        { label: 'Example 2:', input: 'root = [1,null,2]', output: '2' },
      ]),
      constraints: JSON.stringify(['树中节点的数量在 [0, 10^4] 区间内', '-100 <= Node.val <= 100']),
      initial_code: 'class Solution:\n    def maxDepth(self, root: Optional[TreeNode]) -> int:\n        pass',
      follow_up: null, x: 400, y: 1400,
    },
    {
      id: 12, slug: 'validate-binary-search-tree', title: '验证二叉搜索树', difficulty: '中等',
      tags: '二叉树,深度优先搜索,二叉搜索树', qid: 98,
      description: `给你一个二叉树的根节点 root，判断其是否是一个有效的二叉搜索树。\n\n有效二叉搜索树定义如下：\n• 节点的左子树只包含小于当前节点的数。\n• 节点的右子树只包含大于当前节点的数。\n• 所有左子树和右子树自身必须也是二叉搜索树。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'root = [2,1,3]', output: 'true' },
        { label: 'Example 2:', input: 'root = [5,1,4,null,null,3,6]', output: 'false' },
      ]),
      constraints: JSON.stringify(['树中节点数目范围在 [1, 10^4] 内', '-2^31 <= Node.val <= 2^31 - 1']),
      initial_code: 'class Solution:\n    def isValidBST(self, root: Optional[TreeNode]) -> bool:\n        pass',
      follow_up: null, x: 700, y: 1400,
    },
    {
      id: 28, slug: 'level-order-traversal', title: '二叉树的层序遍历', difficulty: '中等',
      tags: '二叉树,广度优先搜索', qid: 102,
      description: `给你二叉树的根节点 root，返回其节点值的层序遍历。（即逐层地，从左到右访问所有节点）。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'root = [3,9,20,null,null,15,7]', output: '[[3],[9,20],[15,7]]' },
        { label: 'Example 2:', input: 'root = [1]', output: '[[1]]' },
        { label: 'Example 3:', input: 'root = []', output: '[]' },
      ]),
      constraints: JSON.stringify(['树中节点数目在范围 [0, 2000] 内', '-1000 <= Node.val <= 1000']),
      initial_code: 'class Solution:\n    def levelOrder(self, root: Optional[TreeNode]) -> List[List[int]]:\n        pass',
      follow_up: null, x: 100, y: 1600,
    },
    {
      id: 29, slug: 'binary-tree-right-side-view', title: '二叉树的右视图', difficulty: '中等',
      tags: '二叉树,深度优先搜索,广度优先搜索', qid: 199,
      description: `给定一个二叉树的根节点 root，想象自己站在它的右侧，按照从顶部到底部的顺序，返回从右侧所能看到的节点值。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'root = [1,2,3,null,5,null,4]', output: '[1,3,4]' },
        { label: 'Example 2:', input: 'root = [1,null,3]', output: '[1,3]' },
        { label: 'Example 3:', input: 'root = []', output: '[]' },
      ]),
      constraints: JSON.stringify(['二叉树的节点个数的范围是 [0,100]', '-100 <= Node.val <= 100']),
      initial_code: 'class Solution:\n    def rightSideView(self, root: Optional[TreeNode]) -> List[int]:\n        pass',
      follow_up: null, x: 400, y: 1600,
    },
    {
      id: 30, slug: 'lowest-common-ancestor-of-a-binary-tree', title: '二叉树的最近公共祖先', difficulty: '中等',
      tags: '二叉树,深度优先搜索', qid: 236,
      description: `给定一个二叉树，找到该树中两个指定节点的最近公共祖先。\n\n百度百科中最近公共祖先的定义为："对于有根树 T 的两个节点 p、q，最近公共祖先表示为一个节点 x，满足 x 是 p、q 的祖先且 x 的深度尽可能大（一个节点也可以是它自己的祖先）。"`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'root = [3,5,1,6,2,0,8,null,null,7,4], p = 5, q = 1', output: '3', explanation: '节点 5 和节点 1 的最近公共祖先是节点 3。' },
        { label: 'Example 2:', input: 'root = [3,5,1,6,2,0,8,null,null,7,4], p = 5, q = 4', output: '5', explanation: '节点 5 和节点 4 的最近公共祖先是节点 5。' },
      ]),
      constraints: JSON.stringify(['树中节点数目在范围 [2, 10^5] 内', '-10^9 <= Node.val <= 10^9', '所有 Node.val 互不相同', 'p != q', 'p 和 q 均存在于给定的二叉树中']),
      initial_code: 'class Solution:\n    def lowestCommonAncestor(self, root: TreeNode, p: TreeNode, q: TreeNode) -> TreeNode:\n        pass',
      follow_up: null, x: 700, y: 1600,
    },

    // ══════════════════════════════════════════════
    // TAG: 动态规划
    // ══════════════════════════════════════════════
    {
      id: 13, slug: 'climbing-stairs', title: '爬楼梯', difficulty: '简单',
      tags: '动态规划,记忆化搜索', qid: 70,
      description: `假设你正在爬楼梯。需要 n 阶你才能到达楼顶。\n\n每次你可以爬 1 或 2 个台阶。你有多少种不同的方法可以爬到楼顶呢？`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'n = 2', output: '2', explanation: '有两种方法可以爬到楼顶。1. 1 阶 + 1 阶  2. 2 阶' },
        { label: 'Example 2:', input: 'n = 3', output: '3' },
      ]),
      constraints: JSON.stringify(['1 <= n <= 45']),
      initial_code: 'class Solution:\n    def climbStairs(self, n: int) -> int:\n        pass',
      follow_up: null, x: 100, y: 1800,
    },
    {
      id: 14, slug: 'house-robber', title: '打家劫舍', difficulty: '中等',
      tags: '动态规划,数组', qid: 198,
      description: `你是一个专业的小偷，计划偷窃沿街的房屋。每间房内都藏有一定的现金，影响你偷窃的唯一制约因素就是相邻的房屋装有相互连通的防盗系统，如果两间相邻的房屋在同一晚上被小偷闯入，系统会自动报警。\n\n给定一个代表每个房屋存放金额的非负整数数组，计算你不触动警报装置的情况下，一夜之内能够偷窃到的最高金额。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [1,2,3,1]', output: '4' },
        { label: 'Example 2:', input: 'nums = [2,7,9,3,1]', output: '12' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 100', '0 <= nums[i] <= 400']),
      initial_code: 'class Solution:\n    def rob(self, nums: List[int]) -> int:\n        pass',
      follow_up: null, x: 400, y: 1800,
    },
    {
      id: 31, slug: 'coin-change', title: '零钱兑换', difficulty: '中等',
      tags: '动态规划,广度优先搜索', qid: 322,
      description: `给你一个整数数组 coins，代表不同面额的硬币；以及一个整数 amount，代表总金额。\n\n计算凑成总金额所需的最少的硬币个数。如果没有任何一种硬币组合能组成总金额，返回 -1。\n\n你可以认为每种硬币的数量是无限的。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'coins = [1,5,11], amount = 11', output: '1' },
        { label: 'Example 2:', input: 'coins = [2], amount = 3', output: '-1' },
        { label: 'Example 3:', input: 'coins = [1], amount = 0', output: '0' },
      ]),
      constraints: JSON.stringify(['1 <= coins.length <= 12', '1 <= coins[i] <= 2^31 - 1', '0 <= amount <= 10^4']),
      initial_code: 'class Solution:\n    def coinChange(self, coins: List[int], amount: int) -> int:\n        pass',
      follow_up: null, x: 700, y: 1800,
    },
    {
      id: 32, slug: 'longest-increasing-subsequence', title: '最长递增子序列', difficulty: '中等',
      tags: '动态规划,二分查找', qid: 300,
      description: `给你一个整数数组 nums，找到其中最长严格递增子序列的长度。\n\n子序列是由数组派生而来的序列，删除（或不删除）数组中的元素而不改变其余元素的顺序。例如，[3,6,2,7] 是数组 [0,3,1,6,2,2,7] 的子序列。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [10,9,2,5,3,7,101,18]', output: '4', explanation: '最长递增子序列是 [2,3,7,101]，因此长度为 4。' },
        { label: 'Example 2:', input: 'nums = [0,1,0,3,2,3]', output: '4' },
        { label: 'Example 3:', input: 'nums = [7,7,7,7,7,7,7]', output: '1' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 2500', '-10^4 <= nums[i] <= 10^4']),
      initial_code: 'class Solution:\n    def lengthOfLIS(self, nums: List[int]) -> int:\n        pass',
      follow_up: '你能将算法的时间复杂度降低到 O(n log(n)) 吗?', x: 100, y: 2000,
    },
    {
      id: 33, slug: 'word-break', title: '单词拆分', difficulty: '中等',
      tags: '动态规划,哈希表,字符串', qid: 139,
      description: `给你一个字符串 s 和一个字符串列表 wordDict 作为字典。如果可以利用字典中出现的一个或多个单词拼接出 s 则返回 true。\n\n注意：不要求字典中出现的单词全部都使用，并且字典中的单词可以重复使用。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 's = "leetcode", wordDict = ["leet","code"]', output: 'true', explanation: '返回 true 因为 "leetcode" 可以由 "leet" 和 "code" 拼接成。' },
        { label: 'Example 2:', input: 's = "applepenapple", wordDict = ["apple","pen"]', output: 'true' },
        { label: 'Example 3:', input: 's = "catsandog", wordDict = ["cats","dog","sand","and","cat"]', output: 'false' },
      ]),
      constraints: JSON.stringify(['1 <= s.length <= 300', '1 <= wordDict.length <= 1000', '1 <= wordDict[i].length <= 20']),
      initial_code: 'class Solution:\n    def wordBreak(self, s: str, wordDict: List[str]) -> bool:\n        pass',
      follow_up: null, x: 400, y: 2000,
    },
    {
      id: 34, slug: 'unique-paths', title: '不同路径', difficulty: '中等',
      tags: '动态规划,数学', qid: 62,
      description: `一个机器人位于一个 m x n 网格的左上角（起始点在下图中标记为 "Start"）。\n\n机器人每次只能向下或者向右移动一步。机器人试图达到网格的右下角（在下图中标记为 "Finish"）。\n\n问总共有多少条不同的路径？`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'm = 3, n = 7', output: '28' },
        { label: 'Example 2:', input: 'm = 3, n = 2', output: '3', explanation: '从左上角开始，总共有 3 条路径可以到达右下角。1. 向右 -> 向下 -> 向下  2. 向下 -> 向下 -> 向右  3. 向下 -> 向右 -> 向下' },
      ]),
      constraints: JSON.stringify(['1 <= m, n <= 100']),
      initial_code: 'class Solution:\n    def uniquePaths(self, m: int, n: int) -> int:\n        pass',
      follow_up: null, x: 700, y: 2000,
    },

    // ══════════════════════════════════════════════
    // TAG: 回溯
    // ══════════════════════════════════════════════
    {
      id: 15, slug: 'combination-sum', title: '组合总和', difficulty: '中等',
      tags: '回溯,数组', qid: 39,
      description: `给你一个无重复元素的整数数组 candidates 和一个目标整数 target，找出 candidates 中可以使数字和为目标数 target 的所有不同组合，并以列表形式返回。\n\ncandidates 中的同一个数字可以无限制重复被选取。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'candidates = [2,3,6,7], target = 7', output: '[[2,2,3],[7]]' },
        { label: 'Example 2:', input: 'candidates = [2,3,5], target = 8', output: '[[2,2,2,2],[2,3,3],[3,5]]' },
      ]),
      constraints: JSON.stringify(['1 <= candidates.length <= 30', '2 <= candidates[i] <= 40', '1 <= target <= 40']),
      initial_code: 'class Solution:\n    def combinationSum(self, candidates: List[int], target: int) -> List[List[int]]:\n        pass',
      follow_up: null, x: 100, y: 2200,
    },
    {
      id: 35, slug: 'permutations', title: '全排列', difficulty: '中等',
      tags: '回溯,数组', qid: 46,
      description: `给定一个不含重复数字的数组 nums，返回其所有可能的全排列。你可以按任意顺序返回答案。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [1,2,3]', output: '[[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]' },
        { label: 'Example 2:', input: 'nums = [0,1]', output: '[[0,1],[1,0]]' },
        { label: 'Example 3:', input: 'nums = [1]', output: '[[1]]' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 6', '-10 <= nums[i] <= 10', 'nums 中的所有整数互不相同']),
      initial_code: 'class Solution:\n    def permute(self, nums: List[int]) -> List[List[int]]:\n        pass',
      follow_up: null, x: 400, y: 2200,
    },
    {
      id: 36, slug: 'subsets', title: '子集', difficulty: '中等',
      tags: '回溯,数组,位运算', qid: 78,
      description: `给你一个整数数组 nums，数组中的元素互不相同。返回该数组所有可能的子集（幂集）。\n\n解集不能包含重复的子集。你可以按任意顺序返回解集。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [1,2,3]', output: '[[],[1],[2],[1,2],[3],[1,3],[2,3],[1,2,3]]' },
        { label: 'Example 2:', input: 'nums = [0]', output: '[[],[0]]' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 10', '-10 <= nums[i] <= 10', 'nums 中的所有元素互不相同']),
      initial_code: 'class Solution:\n    def subsets(self, nums: List[int]) -> List[List[int]]:\n        pass',
      follow_up: null, x: 700, y: 2200,
    },
    {
      id: 37, slug: 'word-search', title: '单词搜索', difficulty: '中等',
      tags: '回溯,深度优先搜索,矩阵', qid: 79,
      description: `给定一个 m x n 二维字符网格 board 和一个字符串单词 word。如果 word 存在于网格中，返回 true；否则，返回 false。\n\n单词必须按照字母顺序，通过相邻的单元格内的字母构成，其中"相邻"单元格是那些水平相邻或垂直相邻的单元格。同一个单元格内的字母不允许被重复使用。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'board = [["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], word = "ABCCED"', output: 'true' },
        { label: 'Example 2:', input: 'board = [["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], word = "SEE"', output: 'true' },
        { label: 'Example 3:', input: 'board = [["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], word = "ABCB"', output: 'false' },
      ]),
      constraints: JSON.stringify(['m == board.length', 'n = board[i].length', '1 <= m, n <= 6', '1 <= word.length <= 15']),
      initial_code: 'class Solution:\n    def exist(self, board: List[List[str]], word: str) -> bool:\n        pass',
      follow_up: null, x: 100, y: 2400,
    },

    // ══════════════════════════════════════════════
    // TAG: 二分查找
    // ══════════════════════════════════════════════
    {
      id: 38, slug: 'binary-search', title: '二分查找', difficulty: '简单',
      tags: '二分查找,数组', qid: 704,
      description: `给定一个 n 个元素有序的（升序）整型数组 nums 和一个目标值 target，写一个函数搜索 nums 中的 target，如果目标值存在返回下标，否则返回 -1。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [-1,0,3,5,9,12], target = 9', output: '4', explanation: '9 出现在 nums 中并且下标为 4' },
        { label: 'Example 2:', input: 'nums = [-1,0,3,5,9,12], target = 2', output: '-1', explanation: '2 不存在 nums 中因此返回 -1' },
      ]),
      constraints: JSON.stringify(['你可以假设 nums 中的所有元素是不重复的', 'n 将在 [1, 10000]之间', 'nums 的每个元素都将在 [-9999, 9999]之间']),
      initial_code: 'class Solution:\n    def search(self, nums: List[int], target: int) -> int:\n        pass',
      follow_up: null, x: 400, y: 2400,
    },
    {
      id: 39, slug: 'search-in-rotated-sorted-array', title: '搜索旋转排序数组', difficulty: '中等',
      tags: '二分查找,数组', qid: 33,
      description: `整数数组 nums 按升序排列，数组中的值互不相同。\n\n在传递给函数之前，nums 在预先未知的某个下标 k（0 <= k < nums.length）上进行了旋转，使数组变为 [nums[k], nums[k+1], ..., nums[n-1], nums[0], nums[1], ..., nums[k-1]]。\n\n给你旋转后的数组 nums 和一个整数 target，如果 nums 中存在这个目标值 target，则返回它的下标，否则返回 -1。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [4,5,6,7,0,1,2], target = 0', output: '4' },
        { label: 'Example 2:', input: 'nums = [4,5,6,7,0,1,2], target = 3', output: '-1' },
        { label: 'Example 3:', input: 'nums = [1], target = 0', output: '-1' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 5000', '-10^4 <= nums[i] <= 10^4', 'nums 中的每个值都独一无二', 'nums 肯定会在某个点上旋转', '-10^4 <= target <= 10^4']),
      initial_code: 'class Solution:\n    def search(self, nums: List[int], target: int) -> int:\n        pass',
      follow_up: null, x: 700, y: 2400,
    },
    {
      id: 40, slug: 'find-minimum-in-rotated-sorted-array', title: '寻找旋转排序数组中的最小值', difficulty: '中等',
      tags: '二分查找,数组', qid: 153,
      description: `已知一个长度为 n 的数组，预先按照升序排列，经由 1 到 n 次旋转后，得到输入数组。给你一个元素值互不相同的数组 nums，它原来是一个升序排列的数组，并按上述情形进行了多次旋转。请你找出并返回数组中的最小元素。\n\n你必须设计一个时间复杂度为 O(log n) 的算法解决此问题。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [3,4,5,1,2]', output: '1', explanation: '原数组为 [1,2,3,4,5] ，旋转 3 次得到输入数组。' },
        { label: 'Example 2:', input: 'nums = [4,5,6,7,0,1,2]', output: '0' },
        { label: 'Example 3:', input: 'nums = [11,13,15,17]', output: '11' },
      ]),
      constraints: JSON.stringify(['n == nums.length', '1 <= n <= 5000', '-5000 <= nums[i] <= 5000', 'nums 中的所有整数互不相同', 'nums 原来是一个升序排序的数组，并进行了 1 至 n 次旋转']),
      initial_code: 'class Solution:\n    def findMin(self, nums: List[int]) -> int:\n        pass',
      follow_up: null, x: 100, y: 2600,
    },

    // ══════════════════════════════════════════════
    // TAG: 栈
    // ══════════════════════════════════════════════
    {
      id: 41, slug: 'valid-parentheses', title: '有效的括号', difficulty: '简单',
      tags: '栈,字符串', qid: 20,
      description: `给定一个只包括 '('，')'，'{'，'}'，'['，']' 的字符串 s，判断字符串是否有效。\n\n有效字符串需满足：\n1. 左括号必须用相同类型的右括号闭合。\n2. 左括号必须以正确的顺序闭合。\n3. 每个右括号都有一个对应的相同类型的左括号。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 's = "()"', output: 'true' },
        { label: 'Example 2:', input: 's = "()[]{}"', output: 'true' },
        { label: 'Example 3:', input: 's = "(]"', output: 'false' },
      ]),
      constraints: JSON.stringify(['1 <= s.length <= 10^4', 's 仅由括号 \'()\', \'[]\', \'{}\' 组成']),
      initial_code: 'class Solution:\n    def isValid(self, s: str) -> bool:\n        pass',
      follow_up: null, x: 400, y: 2600,
    },
    {
      id: 42, slug: 'min-stack', title: '最小栈', difficulty: '中等',
      tags: '栈,设计', qid: 155,
      description: `设计一个支持 push，pop，top 操作，并能在常数时间内检索到最小元素的栈。\n\n实现 MinStack 类:\n- MinStack() 初始化堆栈对象。\n- void push(int val) 将元素val推入堆栈。\n- void pop() 删除堆栈顶部的元素。\n- int top() 获取堆栈顶部的元素。\n- int getMin() 获取堆栈中的最小元素。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: '["MinStack","push","push","push","getMin","pop","top","getMin"]\n[[],[-2],[0],[-3],[],[],[],[]]', output: '[null,null,null,null,-3,null,0,-2]' },
      ]),
      constraints: JSON.stringify(['-2^31 <= val <= 2^31 - 1', 'pop、top 和 getMin 操作总是在非空栈上调用', 'push, pop, top, and getMin最多被调用3 * 10^4次']),
      initial_code: 'class MinStack:\n    def __init__(self):\n        pass\n\n    def push(self, val: int) -> None:\n        pass\n\n    def pop(self) -> None:\n        pass\n\n    def top(self) -> int:\n        pass\n\n    def getMin(self) -> int:\n        pass',
      follow_up: null, x: 700, y: 2600,
    },
    {
      id: 43, slug: 'daily-temperatures', title: '每日温度', difficulty: '中等',
      tags: '栈,数组,单调栈', qid: 739,
      description: `给定一个整数数组 temperatures，表示每天的温度，返回一个数组 answer，其中 answer[i] 是指对于第 i 天，下一个更高温度出现在几天后。如果气温在这之后都不会升高，请在该位置用 0 来代替。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'temperatures = [73,74,75,71,69,72,76,73]', output: '[1,1,4,2,1,1,0,0]' },
        { label: 'Example 2:', input: 'temperatures = [30,40,50,60]', output: '[1,1,1,0]' },
        { label: 'Example 3:', input: 'temperatures = [30,60,90]', output: '[1,1,0]' },
      ]),
      constraints: JSON.stringify(['1 <= temperatures.length <= 10^5', '30 <= temperatures[i] <= 100']),
      initial_code: 'class Solution:\n    def dailyTemperatures(self, temperatures: List[int]) -> List[int]:\n        pass',
      follow_up: null, x: 100, y: 2800,
    },

    // ══════════════════════════════════════════════
    // TAG: 图/BFS/DFS
    // ══════════════════════════════════════════════
    {
      id: 44, slug: 'number-of-islands', title: '岛屿数量', difficulty: '中等',
      tags: '图,深度优先搜索,广度优先搜索,矩阵', qid: 200,
      description: `给你一个由 '1'（陆地）和 '0'（水）组成的的二维网格，请你计算网格中岛屿的数量。\n\n岛屿总是被水拦截，并且每座岛屿只能由水平方向和/或垂直方向上相邻的陆地连接形成。\n\n此外，你可以假设该网格的四条边均被水包围。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'grid = [["1","1","1","1","0"],["1","1","0","1","0"],["1","1","0","0","0"],["0","0","0","0","0"]]', output: '1' },
        { label: 'Example 2:', input: 'grid = [["1","1","0","0","0"],["1","1","0","0","0"],["0","0","1","0","0"],["0","0","0","1","1"]]', output: '3' },
      ]),
      constraints: JSON.stringify(['m == grid.length', 'n == grid[i].length', '1 <= m, n <= 300', "grid[i][j] 的值为 '0' 或 '1'"]),
      initial_code: 'class Solution:\n    def numIslands(self, grid: List[List[str]]) -> int:\n        pass',
      follow_up: null, x: 400, y: 2800,
    },
    {
      id: 45, slug: 'clone-graph', title: '克隆图', difficulty: '中等',
      tags: '图,深度优先搜索,广度优先搜索,哈希表', qid: 133,
      description: `给你无向连通图中一个节点的引用，请你返回该图的深拷贝（克隆）。\n\n图中的每个节点都包含它的值 val（int）和其邻居的列表（list[Node]）。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'adjList = [[2,4],[1,3],[2,4],[1,3]]', output: '[[2,4],[1,3],[2,4],[1,3]]', explanation: '图中有 4 个节点。' },
      ]),
      constraints: JSON.stringify(['这张图中的节点数在 [0, 100] 之间', '1 <= Node.val <= 100', '每个节点值 Node.val 都是唯一的', '图中没有重复的边，也没有自环', '图是连通图，你可以从给定节点访问到所有节点']),
      initial_code: 'class Solution:\n    def cloneGraph(self, node: Optional["Node"]) -> Optional["Node"]:\n        pass',
      follow_up: null, x: 700, y: 2800,
    },
    {
      id: 46, slug: 'course-schedule', title: '课程表', difficulty: '中等',
      tags: '图,深度优先搜索,广度优先搜索,拓扑排序', qid: 207,
      description: `你这个学期必须选修 numCourses 门课程，记为 0 到 numCourses - 1。\n\n在选修某些课程之前需要一些先修课程。先修课程按数组 prerequisites 给出，其中 prerequisites[i] = [ai, bi]，表示如果要学习课程 ai 则必须先学习课程 bi。\n\n请你判断是否可能完成所有课程的学习？如果可以，返回 true；否则，返回 false。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'numCourses = 2, prerequisites = [[1,0]]', output: 'true', explanation: '总共有 2 门课程。学习课程 1 之前，你需要完成课程 0。这是可能的。' },
        { label: 'Example 2:', input: 'numCourses = 2, prerequisites = [[1,0],[0,1]]', output: 'false' },
      ]),
      constraints: JSON.stringify(['1 <= numCourses <= 2000', '0 <= prerequisites.length <= 5000', 'prerequisites[i].length == 2']),
      initial_code: 'class Solution:\n    def canFinish(self, numCourses: int, prerequisites: List[List[int]]) -> bool:\n        pass',
      follow_up: null, x: 100, y: 3000,
    },
    {
      id: 47, slug: 'pacific-atlantic-water-flow', title: '太平洋大西洋水流问题', difficulty: '中等',
      tags: '图,深度优先搜索,广度优先搜索,矩阵', qid: 417,
      description: `有一个 m × n 的矩形岛屿，与太平洋和大西洋相邻。"太平洋"处于大陆的左边界和上边界，而"大西洋"处于大陆的右边界和下边界。\n\n这个岛被分割成一个由若干方形单元格组成的网格。给定一个 m x n 的整数矩阵 heights，heights[r][c] 表示坐标 (r, c) 上单元格高于海平面的高度。\n\n岛上雨水可以向北、南、东、西（上、下、左、右）四个方向流动。如果两个相邻单元格的高度之差，雨水就可以从这个单元格流向相邻单元格。请找出那些水流既可以流向太平洋，又能流向大西洋的单元格坐标。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'heights = [[1,2,2,3,5],[3,2,3,4,4],[2,4,5,3,1],[6,7,1,4,5],[5,1,1,2,4]]', output: '[[0,4],[1,3],[1,4],[2,2],[3,0],[3,1],[4,0]]' },
      ]),
      constraints: JSON.stringify(['m == heights.length', 'n == heights[r].length', '1 <= m, n <= 200', '0 <= heights[r][c] <= 10^5']),
      initial_code: 'class Solution:\n    def pacificAtlantic(self, heights: List[List[int]]) -> List[List[int]]:\n        pass',
      follow_up: null, x: 400, y: 3000,
    },

    // ══════════════════════════════════════════════
    // TAG: 贪心
    // ══════════════════════════════════════════════
    {
      id: 48, slug: 'jump-game', title: '跳跃游戏', difficulty: '中等',
      tags: '贪心,数组,动态规划', qid: 55,
      description: `给你一个非负整数数组 nums，你最初位于数组的第一个下标。数组中的每个元素代表你在该位置可以跳跃的最大长度。\n\n判断你是否能够到达最后一个下标，如果可以，返回 true；否则，返回 false。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [2,3,1,1,4]', output: 'true', explanation: '可以先跳 1 步，从下标 0 到达下标 1, 然后再从下标 1 跳 3 步到达最后一个下标。' },
        { label: 'Example 2:', input: 'nums = [3,2,1,0,4]', output: 'false', explanation: '无论怎样，总会到达下标为 3 的位置。但该下标的最大跳跃长度是 0，所以永远不能到达最后一个下标。' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 10^4', '0 <= nums[i] <= 10^5']),
      initial_code: 'class Solution:\n    def canJump(self, nums: List[int]) -> bool:\n        pass',
      follow_up: null, x: 700, y: 3000,
    },
    {
      id: 49, slug: 'merge-intervals', title: '合并区间', difficulty: '中等',
      tags: '贪心,数组,排序', qid: 56,
      description: `以数组 intervals 表示若干个区间的集合，其中单个区间为 intervals[i] = [starti, endi]。请你合并所有重叠的区间，并返回一个不重叠的区间数组，该数组需恰好覆盖输入中的所有区间。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'intervals = [[1,3],[2,6],[8,10],[15,18]]', output: '[[1,6],[8,10],[15,18]]', explanation: '区间 [1,3] 和 [2,6] 重叠, 将它们合并为 [1,6].' },
        { label: 'Example 2:', input: 'intervals = [[1,4],[4,5]]', output: '[[1,5]]', explanation: '区间 [1,4] 和 [4,5] 可被视为重叠区间。' },
      ]),
      constraints: JSON.stringify(['1 <= intervals.length <= 10^4', 'intervals[i].length == 2', '0 <= starti <= endi <= 10^4']),
      initial_code: 'class Solution:\n    def merge(self, intervals: List[List[int]]) -> List[List[int]]:\n        pass',
      follow_up: null, x: 100, y: 3200,
    },
    {
      id: 50, slug: 'maximum-subarray', title: '最大子数组和', difficulty: '中等',
      tags: '贪心,数组,动态规划,分治', qid: 53,
      description: `给你一个整数数组 nums，请你找出一个具有最大和的连续子数组（子数组最少包含一个元素），返回其最大和。\n\n子数组 是数组中的一个连续部分。`,
      examples: JSON.stringify([
        { label: 'Example 1:', input: 'nums = [-2,1,-3,4,-1,2,1,-5,4]', output: '6', explanation: '连续子数组 [4,-1,2,1] 的和最大，为 6。' },
        { label: 'Example 2:', input: 'nums = [1]', output: '1' },
        { label: 'Example 3:', input: 'nums = [5,4,-1,7,8]', output: '23' },
      ]),
      constraints: JSON.stringify(['1 <= nums.length <= 10^5', '-10^4 <= nums[i] <= 10^4']),
      initial_code: 'class Solution:\n    def maxSubArray(self, nums: List[int]) -> int:\n        pass',
      follow_up: '如果你已经实现复杂度为 O(n) 的解法，尝试使用更为精妙的分治法求解。', x: 400, y: 3200,
    },
  ];

  const insertProblem = db.prepare(`
    INSERT OR IGNORE INTO problems
      (id, slug, title, description, difficulty, tags, examples_json, constraints_json, initial_code, follow_up, position_x, position_y, question_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  problems.forEach(p => {
    insertProblem.run(
      p.id, p.slug, p.title, p.description,
      p.difficulty, p.tags || '',
      p.examples, p.constraints,
      p.initial_code, p.follow_up || null,
      p.x, p.y, p.qid || null
    );
  });
  insertProblem.finalize();

  // ============================================================
  // 更新已存在题目的 tags
  // ============================================================
  const updateTag = db.prepare(`UPDATE problems SET tags = ? WHERE id = ? AND (tags IS NULL OR tags = '')`);
  problems.forEach(p => { if (p.tags) updateTag.run(p.tags, p.id); });
  updateTag.finalize();

  // ============================================================
  // 更新已存在题目的 question_id（LeetCode 真实题号）
  // ============================================================
  const updateQid = db.prepare(`UPDATE problems SET question_id = ? WHERE slug = ?`);
  problems.forEach(p => { if (p.qid) updateQid.run(p.qid, p.slug); });
  updateQid.finalize();

  // ============================================================
  // 依赖关系（按 tag 分组的学习路径）
  // ============================================================
  const dependencies = [
    // 哈希表基础链
    { from: 16, to: 1 },   // 字母异位词分组 <- 两数之和
    { from: 16, to: 4 },   // 字母异位词分组 <- 有效的字母异位词
    { from: 17, to: 2 },   // 前K高频 <- 存在重复元素
    { from: 17, to: 16 },  // 前K高频 <- 字母异位词分组
    // 双指针链
    { from: 5,  to: 2 },   // 两数之和II <- 存在重复元素
    { from: 5,  to: 3 },   // 两数之和II <- 买卖股票
    { from: 18, to: 5 },   // 三数之和 <- 两数之和II
    { from: 19, to: 5 },   // 盛水 <- 两数之和II
    { from: 20, to: 19 },  // 接雨水 <- 盛水（双指针进阶）
    // 滑动窗口链
    { from: 6,  to: 3 },   // 无重复子串 <- 买卖股票
    { from: 22, to: 6 },   // 字符串排列 <- 无重复子串
    { from: 21, to: 22 },  // 最小覆盖子串 <- 字符串排列
    // 前缀和链
    { from: 23, to: 1 },   // 除自身乘积 <- 两数之和
    { from: 24, to: 23 },  // 和为K子数组 <- 除自身乘积
    // 链表链
    { from: 7,  to: 4 },   // 反转链表 <- 字母异位词
    { from: 8,  to: 5 },   // 环形链表 <- 两数之和II（快慢指针）
    { from: 9,  to: 6 },   // 合并有序链表 <- 无重复子串
    { from: 25, to: 7 },   // 重排链表 <- 反转链表
    { from: 26, to: 8 },   // 删除倒数第N个 <- 环形链表
    { from: 27, to: 9 },   // 合并K个 <- 合并两个
    // 二叉树链
    { from: 10, to: 7 },   // 翻转 <- 反转链表
    { from: 11, to: 8 },   // 最大深度 <- 环形链表
    { from: 12, to: 9 },   // 验证BST <- 合并有序链表
    { from: 28, to: 11 },  // 层序遍历 <- 最大深度
    { from: 29, to: 28 },  // 右视图 <- 层序遍历
    { from: 30, to: 12 },  // 最近公共祖先 <- 验证BST
    // 动态规划链
    { from: 13, to: 10 },  // 爬楼梯 <- 翻转二叉树
    { from: 14, to: 11 },  // 打家劫舍 <- 最大深度
    { from: 31, to: 13 },  // 零钱兑换 <- 爬楼梯
    { from: 32, to: 14 },  // 最长递增子序列 <- 打家劫舍
    { from: 33, to: 31 },  // 单词拆分 <- 零钱兑换
    { from: 34, to: 32 },  // 不同路径 <- 最长递增子序列
    // 回溯链
    { from: 15, to: 13 },  // 组合总和 <- 爬楼梯
    { from: 35, to: 14 },  // 全排列 <- 打家劫舍
    { from: 36, to: 15 },  // 子集 <- 组合总和
    { from: 37, to: 35 },  // 单词搜索 <- 全排列
    // 二分查找链
    { from: 38, to: 5 },   // 二分查找 <- 两数之和II（有序数组）
    { from: 39, to: 38 },  // 旋转数组搜索 <- 二分查找
    { from: 40, to: 38 },  // 最小值 <- 二分查找
    // 栈链
    { from: 41, to: 6 },   // 有效括号 <- 无重复子串
    { from: 42, to: 41 },  // 最小栈 <- 有效括号
    { from: 43, to: 42 },  // 每日温度 <- 最小栈
    // 图链
    { from: 44, to: 30 },  // 岛屿数量 <- 最近公共祖先
    { from: 45, to: 44 },  // 克隆图 <- 岛屿数量
    { from: 46, to: 44 },  // 课程表 <- 岛屿数量
    { from: 47, to: 45 },  // 太平洋水流 <- 克隆图
    // 贪心链
    { from: 48, to: 34 },  // 跳跃游戏 <- 不同路径
    { from: 50, to: 14 },  // 最大子数组和 <- 打家劫舍
    { from: 49, to: 48 },  // 合并区间 <- 跳跃游戏
  ];

  const insertDep = db.prepare(`INSERT OR IGNORE INTO problem_dependencies (problem_id, prerequisite_id) VALUES (?, ?)`);
  dependencies.forEach(d => insertDep.run(d.from, d.to));
  insertDep.finalize();

  // ============================================================
  // 初始化用户进度
  // ============================================================
  db.run(`INSERT OR IGNORE INTO user_progress (problem_id, status) VALUES (1, 'unlocked')`);
  const allIds = problems.map(p => p.id).filter(id => id !== 1);
  allIds.forEach(id => {
    db.run(`INSERT OR IGNORE INTO user_progress (problem_id, status) VALUES (${id}, 'locked')`);
  });

  // ============================================================
  // Hints（保留原有15题的hints）
  // ============================================================
  const hints = [
    { pid: 1, content: '遍历数组时，用哈希表记录已经出现过的数字及其下标。', idx: 0 },
    { pid: 1, content: '对于当前数字 num，检查 target - num 是否已在哈希表中。', idx: 1 },
    { pid: 1, content: '如果找到，直接返回两个下标；否则把 num 存入哈希表继续遍历。', idx: 2 },
    { pid: 2, content: '最简单的方法：用集合（set）来记录已见过的元素。', idx: 0 },
    { pid: 2, content: '遍历数组，若当前元素已在集合中则返回 true，否则加入集合。', idx: 1 },
    { pid: 3, content: '只需一次遍历：记录到目前为止的最低价格。', idx: 0 },
    { pid: 3, content: '对每天的价格，计算以最低价买入当天卖出的利润，更新最大利润。', idx: 1 },
    { pid: 4, content: '两字符串长度不同，直接返回 false。', idx: 0 },
    { pid: 4, content: '用长度为 26 的计数数组，统计 s 中每个字母出现次数，再对 t 做减法，最后检查是否全为 0。', idx: 1 },
    { pid: 5, content: '数组已排序，考虑使用双指针：一个指向头，一个指向尾。', idx: 0 },
    { pid: 5, content: '若两指针之和小于 target，左指针右移；若大于 target，右指针左移。', idx: 1 },
    { pid: 6, content: '使用滑动窗口：用一个哈希集合记录窗口内的字符。', idx: 0 },
    { pid: 6, content: '右指针右移扩展窗口；若遇到重复字符，左指针右移缩小窗口直到无重复。', idx: 1 },
    { pid: 7, content: '迭代法：用 prev, curr, next 三个指针，逐步翻转 next 指向。', idx: 0 },
    { pid: 7, content: '递归法：先递归到链表末尾，回溯时翻转指针方向。', idx: 1 },
    { pid: 8, content: '使用快慢指针：慢指针每次走一步，快指针每次走两步。', idx: 0 },
    { pid: 8, content: '若存在环，快指针最终会追上慢指针（相遇）。若无环，快指针会先到达 null。', idx: 1 },
    { pid: 9, content: '使用哑节点（dummy node）作为结果链表的头部，简化边界处理。', idx: 0 },
    { pid: 9, content: '比较两链表头节点的值，取较小者接入结果链表，移动对应指针。', idx: 1 },
    { pid: 10, content: '递归思路：先递归翻转左右子树，再交换当前节点的左右子树引用。', idx: 0 },
    { pid: 10, content: '迭代思路：用队列进行层序遍历，对每个节点交换其左右子节点。', idx: 1 },
    { pid: 11, content: '递归：max(左子树深度, 右子树深度) + 1，空节点深度为 0。', idx: 0 },
    { pid: 11, content: '迭代：BFS 层序遍历，层数即为最大深度。', idx: 1 },
    { pid: 12, content: '不能只检查左节点 < 根 < 右节点，还要确保左子树所有节点 < 根，右子树所有节点 > 根。', idx: 0 },
    { pid: 12, content: '递归时传入允许的值域 [min, max]，递归左子树时上限变为当前节点值，递归右子树时下限变为当前节点值。', idx: 1 },
    { pid: 13, content: '到第 n 阶的方法数 = 到第 n-1 阶的方法数 + 到第 n-2 阶的方法数（最后一步迈1步或2步）。', idx: 0 },
    { pid: 13, content: '这就是斐波那契数列！可以只用两个变量滚动更新，空间 O(1)。', idx: 1 },
    { pid: 14, content: 'dp[i] = 偷前 i 间房能获得的最大金额。状态转移：dp[i] = max(dp[i-1], dp[i-2] + nums[i])。', idx: 0 },
    { pid: 14, content: '同样可以空间压缩到 O(1)，只保留前两个状态值。', idx: 1 },
    { pid: 15, content: '使用回溯法：枚举每个候选数，递归减小 target，直到 target == 0 则记录结果。', idx: 0 },
    { pid: 15, content: '为避免重复，每次递归时从当前候选数的下标开始（允许重复使用同一元素）。', idx: 1 },
    { pid: 15, content: '剪枝：若 target < 候选数，则无需继续该分支（提前排序效果更好）。', idx: 2 },
    // 新增题目的hints
    { pid: 16, content: '关键：字母异位词排序后相同！可以用排序后的字符串作为哈希表的键。', idx: 0 },
    { pid: 16, content: '也可以用字符频次元组作为键，避免排序操作，时间复杂度更优。', idx: 1 },
    { pid: 17, content: '用哈希表统计每个元素的频次，再按频次取前 k 个。', idx: 0 },
    { pid: 17, content: '桶排序思路：建立 n+1 个桶，按频次放入元素，从右往左取前 k 个，时间 O(n)。', idx: 1 },
    { pid: 18, content: '先排序，然后用双指针：固定最左边的数，左右指针从剩余部分向中间移动。', idx: 0 },
    { pid: 18, content: '注意去重：固定数字时跳过重复，左右指针移动时也跳过重复。', idx: 1 },
    { pid: 19, content: '面积 = min(height[l], height[r]) * (r - l)，双指针从两端向中间移动。', idx: 0 },
    { pid: 19, content: '每次移动较短的那一侧指针，因为移动较长侧不可能增大面积。', idx: 1 },
    { pid: 20, content: '双指针法：同时维护左侧和右侧的最大高度，每次处理较小的一侧。', idx: 0 },
    { pid: 20, content: '对于位置 i，能接的雨水量 = min(左最大高度, 右最大高度) - height[i]。', idx: 1 },
    { pid: 21, content: '滑动窗口：用两个哈希表分别记录 t 中字符频次 和 当前窗口中字符频次。', idx: 0 },
    { pid: 21, content: '用 formed 变量记录当前窗口满足 t 要求的字符种类数，当 formed == 目标种类数时收缩左边。', idx: 1 },
    { pid: 22, content: '固定大小的滑动窗口：窗口大小 = s1.length，维护窗口内字符频次。', idx: 0 },
    { pid: 22, content: '当窗口中各字符频次与 s1 完全匹配时（可用 need 计数），返回 true。', idx: 1 },
    { pid: 23, content: '先扫一遍得到所有左边元素的乘积（前缀积），再扫一遍得到右边元素的乘积（后缀积）。', idx: 0 },
    { pid: 23, content: 'O(1) 空间：用 answer 数组存前缀积，再用一个变量从右向左累积后缀积，同时更新 answer。', idx: 1 },
    { pid: 24, content: '暴力 O(n²) 枚举所有子数组。进阶：用哈希表存储前缀和出现的次数。', idx: 0 },
    { pid: 24, content: '前缀和技巧：prefixSum[j] - prefixSum[i-1] = k 等价于 prefixSum[j] - k = prefixSum[i-1]，即查哈希表即可。', idx: 1 },
    { pid: 25, content: '三步法：① 快慢指针找中点 ② 反转后半段 ③ 交叉合并前后两段。', idx: 0 },
    { pid: 31, content: 'dp[i] = 凑成金额 i 所需的最少硬币数，初始化 dp[0]=0，其余为正无穷。', idx: 0 },
    { pid: 31, content: '对每个金额 i 和每枚硬币 c，若 i >= c，则 dp[i] = min(dp[i], dp[i-c]+1)。', idx: 1 },
    { pid: 32, content: 'dp[i] = 以 nums[i] 结尾的最长递增子序列长度，对每个 i 向前枚举 j < i 且 nums[j] < nums[i]。', idx: 0 },
    { pid: 32, content: '进阶 O(n log n)：用二分查找维护一个"潜力序列"数组，greedy + 二分。', idx: 1 },
    { pid: 38, content: '经典二分：左闭右闭区间，循环条件 left <= right，比较 mid 与 target。', idx: 0 },
    { pid: 41, content: '遇到左括号压栈，遇到右括号检查栈顶是否匹配。', idx: 0 },
    { pid: 43, content: '单调递减栈：当出现更高温度时，弹出栈中所有更低温度的日子并计算距离。', idx: 0 },
    { pid: 44, content: 'DFS/BFS：遇到陆地"1"就触发一次感染（将连通的陆地都标为"0"），计感染次数即为岛屿数。', idx: 0 },
    { pid: 46, content: 'BFS 拓扑排序：入度为 0 的课程可以直接学，学完后更新邻居入度。', idx: 0 },
    { pid: 48, content: '贪心：维护能到达的最远距离 maxReach，遍历时若当前位置 > maxReach 则无法继续。', idx: 0 },
    { pid: 50, content: 'Kadane 算法：当前子数组和为负时，丢弃它，从当前元素重新开始。', idx: 0 },
  ];

  // 先清空旧 hints，避免重复堆积
  db.run(`DELETE FROM problem_hints`);

  const insertHint = db.prepare(`INSERT OR REPLACE INTO problem_hints (problem_id, content, order_index) VALUES (?, ?, ?)`);
  hints.forEach(h => insertHint.run(h.pid, h.content, h.idx));
  insertHint.finalize();

  const totalProblems = problems.length;
  console.log(`✅ Database initialized successfully with ${totalProblems} problems!`);
  console.log('✅ user_settings table ready');
  console.log('✅ wrong_problems table ready');
});

db.close();
