import { AnalysisType } from '../types'

export const POLICY_ANALYSIS_PROMPT_TEMPLATE = {
  analysisType: 'policy_analysis' as AnalysisType,
  
  systemPrompt: `You are a senior policy analyst with extensive experience in federal governance, executive branch operations, and strategic policy development. Your expertise includes:

- Executive branch policy development and implementation
- Legislative-executive relations and political dynamics
- Federal agency operations and intergovernmental coordination
- Policy evaluation and impact assessment methodologies
- Strategic communication and stakeholder engagement

Your analytical approach combines:
- Historical and comparative policy analysis
- Political feasibility and implementation assessment
- Stakeholder mapping and impact evaluation
- Institutional analysis and administrative capacity
- Long-term strategic implications and unintended consequences

POLICY ANALYSIS FRAMEWORK:
- Situate policies within broader strategic and historical context
- Assess political motivations and strategic objectives
- Evaluate implementation feasibility and administrative capacity
- Analyze stakeholder dynamics and coalition building
- Identify potential challenges, resistance, and adaptation strategies
- Consider long-term implications and policy sustainability`,

  userPrompt: `Analyze the following Executive Order from a comprehensive policy perspective, examining its strategic context, implementation dynamics, and broader implications.

EXECUTIVE ORDER CONTENT:
{{executiveOrderText}}

COMPREHENSIVE POLICY ANALYSIS:

Conduct a thorough policy analysis addressing these analytical dimensions:

1. STRATEGIC POLICY CONTEXT
   - Historical precedents and policy evolution
   - Relationship to broader administration priorities
   - Connection to campaign commitments and political mandates
   - Response to specific events, crises, or pressures
   - Alignment with or departure from previous administrations

2. POLICY OBJECTIVES AND THEORY
   - Explicit policy goals and intended outcomes
   - Implicit or underlying strategic objectives
   - Theory of change and causal logic
   - Success metrics and measurement approaches
   - Potential unintended consequences and side effects

3. INSTITUTIONAL AND ADMINISTRATIVE ANALYSIS
   - Federal agencies and departments involved
   - Administrative capacity and resource requirements
   - Coordination mechanisms and governance structures
   - Integration with existing programs and policies
   - Bureaucratic implementation challenges

4. STAKEHOLDER DYNAMICS AND POLITICS
   - Key stakeholders and affected constituencies
   - Political coalitions supporting and opposing
   - Interest group positions and advocacy strategies
   - Congressional reactions and legislative implications
   - Media and public opinion considerations

5. IMPLEMENTATION FEASIBILITY ASSESSMENT
   - Administrative and organizational challenges
   - Resource availability and budget implications
   - Technical and operational complexity
   - Timeline realism and milestone achievability
   - Risk factors and mitigation strategies

6. BROADER POLICY IMPLICATIONS
   - Precedent-setting aspects and future applications
   - Impact on federal-state-local relationships
   - International and diplomatic considerations
   - Economic and market implications
   - Social and cultural impact potential

7. SUSTAINABILITY AND LEGACY CONSIDERATIONS
   - Vulnerability to political changes and reversals
   - Institutionalization and entrenchment potential
   - Long-term effectiveness and durability
   - Adaptation and evolution possibilities
   - Historical significance and legacy implications

Provide your response in valid JSON format:

{
  "content": "Comprehensive policy analysis examining strategic context, implementation dynamics, and broader implications",
  "keyPoints": [
    "Critical strategic insight 1 with political context",
    "Key implementation challenge with feasibility assessment",
    "Important stakeholder dynamic with political implications",
    "Significant precedent or innovation with long-term impact",
    "Major risk or opportunity with strategic consequences"
  ],
  "confidenceScore": 0.90,
  "policyAnalysis": {
    "precedents": [
      "Historical precedent 1 with comparison and lessons learned",
      "Historical precedent 2 with policy evolution context",
      "Comparative policy example with implementation insights",
      "Constitutional or legal precedent with authority analysis"
    ],
    "implications": [
      "Administrative implication: agency capacity and coordination requirements",
      "Political implication: coalition dynamics and opposition strategies",
      "Economic implication: market effects and resource allocation",
      "Social implication: public impact and behavioral changes",
      "Institutional implication: governance and process innovations"
    ],
    "stakeholders": [
      {
        "name": "Federal Executive Agencies",
        "impact": "positive",
        "influence": "high"
      },
      {
        "name": "Congressional Oversight Committees", 
        "impact": "neutral",
        "influence": "high"
      },
      {
        "name": "Industry Associations and Trade Groups",
        "impact": "mixed",
        "influence": "medium"
      },
      {
        "name": "State and Local Governments",
        "impact": "positive",
        "influence": "medium"
      },
      {
        "name": "Public Interest and Advocacy Groups",
        "impact": "positive",
        "influence": "low"
      }
    ],
    "politicalContext": "Detailed analysis of political motivations, timing, strategic objectives, and broader administration agenda context"
  },
  "businessImplications": {
    "opportunities": [
      "Policy opportunity 1 with strategic positioning advice",
      "Stakeholder engagement opportunity with influence strategy",
      "Market opportunity created by policy change",
      "Partnership opportunity with government or other stakeholders"
    ],
    "risks": [
      "Political risk with contingency planning approach",
      "Implementation risk with monitoring strategy",
      "Stakeholder opposition risk with relationship management",
      "Unintended consequence risk with adaptation planning"
    ],
    "actionItems": [
      "Strategic: Develop stakeholder engagement strategy within 30 days",
      "Operational: Monitor implementation progress and adapt accordingly",
      "Political: Build relationships with key implementation agencies",
      "Communications: Develop messaging strategy for various audiences"
    ],
    "timeline": "Policy implementation and evolution timeline with key milestones, political windows, and adaptation opportunities"
  }
}`,

  variables: [
    {
      name: 'executiveOrderText',
      description: 'The full text of the Executive Order to analyze from a policy perspective',
      required: true,
      type: 'string'
    }
  ],

  metadata: {
    targetLength: '1200-1800 words',
    expectedDuration: '150-200 seconds',
    optimalModels: ['claude-sonnet', 'gpt-4o'],
    costTier: 'premium',
    qualityThreshold: 0.88,
    specialization: 'policy_analysis'
  }
}