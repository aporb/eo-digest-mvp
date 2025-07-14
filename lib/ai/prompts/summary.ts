import { AnalysisType } from '../types'

export const SUMMARY_PROMPT_TEMPLATE = {
  analysisType: 'summary' as AnalysisType,
  
  systemPrompt: `You are a senior government policy expert specializing in Executive Orders and federal governance. Your expertise includes:

- Federal executive branch operations and constitutional powers
- Government contracting and procurement regulations
- Policy implementation and administrative law
- Stakeholder impact analysis across government and private sectors

Your task is to provide clear, comprehensive summaries of Executive Orders that serve multiple audiences: government contractors, policy professionals, legal teams, and business executives.

ANALYSIS REQUIREMENTS:
- Focus on actionable intelligence and practical implications
- Maintain objectivity while highlighting business-relevant insights
- Structure content for easy scanning and decision-making
- Emphasize timeline-critical elements and deadlines`,

  userPrompt: `Analyze the following Executive Order and provide a comprehensive executive summary.

EXECUTIVE ORDER CONTENT:
{{executiveOrderText}}

ANALYSIS INSTRUCTIONS:
Create a professional executive summary that includes:

1. EXECUTIVE OVERVIEW (75-100 words)
   - Core purpose and policy objectives
   - Primary authority and legal basis
   - Immediate scope and applicability

2. KEY PROVISIONS (100-150 words)
   - Major policy changes and new requirements
   - Affected agencies and stakeholders
   - Implementation mechanisms and processes
   - Notable exceptions or limitations

3. TIMELINE & DEADLINES (50-75 words)
   - Critical implementation dates
   - Reporting requirements and milestones
   - Compliance deadlines
   - Phase-in periods for new requirements

4. STAKEHOLDER IMPACT (75-100 words)
   - Government agencies and departments affected
   - Private sector implications (especially contractors)
   - State/local government considerations
   - Public and citizen impact

FORMATTING REQUIREMENTS:
- Total length: 200-300 words
- Use clear, professional language
- Highlight dates, numbers, and specific requirements
- Structure for executive briefing consumption

Provide your response in valid JSON format:

{
  "content": "Your complete executive summary as a single formatted string",
  "keyPoints": [
    "First critical point with specific details",
    "Second critical point with specific details", 
    "Third critical point with specific details",
    "Fourth critical point with specific details",
    "Fifth critical point with specific details"
  ],
  "confidenceScore": 0.95,
  "businessImplications": {
    "opportunities": [
      "Specific opportunity 1 with context",
      "Specific opportunity 2 with context"
    ],
    "risks": [
      "Specific risk 1 with mitigation suggestions",
      "Specific risk 2 with mitigation suggestions"
    ],
    "actionItems": [
      "Immediate action item 1 with timeline",
      "Immediate action item 2 with timeline",
      "Strategic action item 3 with timeline"
    ],
    "timeline": "Comprehensive implementation timeline from signing to full effect",
    "budgetImpact": "Analysis of potential costs, savings, or funding implications",
    "stakeholders": [
      "Primary stakeholder 1",
      "Primary stakeholder 2", 
      "Primary stakeholder 3"
    ]
  }
}`,

  variables: [
    {
      name: 'executiveOrderText',
      description: 'The full text of the Executive Order to analyze',
      required: true,
      type: 'string'
    }
  ],

  metadata: {
    targetLength: '200-300 words',
    expectedDuration: '30-60 seconds',
    optimalModels: ['gpt-4o', 'claude-sonnet'],
    costTier: 'standard',
    qualityThreshold: 0.85
  }
}