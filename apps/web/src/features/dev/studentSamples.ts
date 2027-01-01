/**
 * Labelled sample content for laying out four student screens in the component catalogue.
 * It is imported only by the development catalogue and never by an app route.
 */
import type { AttemptResult } from '@/lib/api/assessment-types'
import type { Drive, WeeklyTask } from '@/lib/api/student-types'

const Q1 = 'A train 150 m long passes a pole in 10 seconds. What is its speed in km/h?'
const Q2 = 'Which data structure gives O(1) average time to look up a value by key?'
const Q4 = 'Choose the sentence that is grammatically correct.'

export const SAMPLE_RESULT: AttemptResult = {
  attemptId: 'sample-attempt',
  assessmentId: 'sample-assessment',
  pendingCount: 0,
  accuracyPercent: 67,
  autoSubmitted: false,
  assessmentTitle: 'Sample aptitude and core CS test',
  score: 4,
  maxScore: 6,
  timeSpentSeconds: 1260,
  topics: [
    { topic: 'Quantitative aptitude', correct: 2, total: 2 },
    { topic: 'Data structures', correct: 1, total: 2 },
    { topic: 'Verbal ability', correct: 0, total: 1 },
    { topic: 'Databases', correct: 1, total: 1 },
  ],
  answers: [
    {
      questionId: 'q1',
      prompt: Q1,
      type: 'mcq_single',
      marks: 1,
      yourAnswer: '54 km/h',
      correctAnswer: '54 km/h',
      correct: true,
      awarded: 1,
      explanation: '150 m in 10 s is 15 m/s, and 15 m/s multiplied by 3.6 is 54 km/h.',
    },
    {
      questionId: 'q2',
      prompt: Q2,
      type: 'mcq_single',
      marks: 1,
      yourAnswer: 'Binary search tree',
      correctAnswer: 'Hash table',
      correct: false,
      awarded: 0,
      explanation: 'A balanced search tree takes O(log n). A hash table averages O(1).',
    },
    {
      questionId: 'q4',
      prompt: Q4,
      type: 'mcq_single',
      marks: 1,
      yourAnswer: null,
      correctAnswer: 'Each of the students has submitted the form.',
      correct: false,
      awarded: 0,
      explanation: '"Each" is singular, so the verb is "has".',
    },
  ],
  recommended: [
    {
      topic: 'Verbal ability',
      reason: 'You did not answer the one verbal question.',
      to: '/s/training/non-technical',
    },
    {
      topic: 'Data structures',
      reason: 'One of two answers was incorrect.',
      to: '/s/training/technical',
    },
  ],
}

export const SAMPLE_TASKS: WeeklyTask[] = [
  {
    id: 't1',
    title: 'Practise 10 SQL join questions',
    priority: 'high',
    reason: 'SQL is a core skill for Data Analyst, and your last test showed a gap in joins.',
    estimatedMinutes: 45,
    done: false,
  },
  {
    id: 't2',
    title: 'Add a measurable result to your main project',
    priority: 'medium',
    reason: 'Your resume analysis found no numbers in your project descriptions.',
    estimatedMinutes: 20,
    done: false,
  },
  {
    id: 't3',
    title: 'Read the lesson on hash tables',
    priority: 'low',
    reason: 'You marked Backend Developer as an interest, and data structures are a core skill.',
    estimatedMinutes: 30,
    done: true,
  },
]

export const SAMPLE_DRIVE: Drive = {
  id: 'sample-drive',
  company: 'Sample Company',
  role: 'Associate Software Engineer',
  location: 'Hyderabad',
  deadline: '2026-12-05T18:00:00Z',
  summary:
    'A sample drive used to lay out the screen. The criteria below show each status: met, not met and unknown.',
  criteria: [
    {
      id: 'c1',
      label: 'Minimum CGPA',
      requirement: '7.0 or above',
      yourValue: '8.4',
      status: 'met',
    },
    {
      id: 'c2',
      label: 'Active backlogs',
      requirement: 'None',
      yourValue: '1',
      status: 'not_met',
    },
    {
      id: 'c3',
      label: 'Department',
      requirement: 'CSE, IT or ECE',
      yourValue: 'CSE',
      status: 'met',
    },
    {
      id: 'c4',
      label: '10th percentage',
      requirement: '60% or above',
      yourValue: null,
      status: 'unknown',
    },
  ],
}
