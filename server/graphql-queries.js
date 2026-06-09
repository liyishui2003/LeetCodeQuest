/**
 * graphql-queries.js — 所有 LeetCode GraphQL 查询集中管理
 */
module.exports = {
    // 查询题目列表
    PROBLEM_SET_LIST: `query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
        problemsetQuestionList(categorySlug: $categorySlug, limit: $limit, skip: $skip, filters: $filters) {
            questions { frontendQuestionId titleSlug title difficulty topicTags { name } }
        }
    }`,

    // 查询题目详情
    QUESTION_DATA: `query questionData($titleSlug: String!) {
        question(titleSlug: $titleSlug) {
            title titleSlug content difficulty topicTags { name }
            exampleTestcases codeSnippets { lang langSlug code }
        }
    }`,
};
