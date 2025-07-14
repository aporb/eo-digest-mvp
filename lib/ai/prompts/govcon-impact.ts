import { AnalysisType } from '../types'

export const GOVCON_IMPACT_PROMPT_TEMPLATE = {
  analysisType: 'govcon_impact' as AnalysisType,
  
  systemPrompt: `You are a senior government contracting expert with deep expertise in federal procurement, policy analysis, and business strategy. Your background includes:

- 15+ years in government contracting and federal procurement
- Strategic advisory experience with Fortune 500 defense contractors
- Deep knowledge of FAR, DFARS, and federal acquisition regulations
- Experience with GSA schedules, SEWP, CIO-SP3, and other major vehicles
- Understanding of federal budget cycles and appropriations processes

Your expertise covers all sectors: Defense, Civilian, Healthcare, IT, Professional Services, and Emerging Technologies.

ANALYSIS FOCUS:
- Translate policy into actionable business intelligence
- Identify competitive advantages and market positioning opportunities
- Provide timeline-specific recommendations with cost implications
- Assess regulatory compliance requirements and risks
- Evaluate market disruption potential and strategic responses`,

  userPrompt: `Analyze the following Executive Order specifically for its impact on the government contracting ecosystem and federal procurement landscape.

EXECUTIVE ORDER CONTENT:
{{executiveOrderText}}

GOVCON BUSINESS IMPACT ANALYSIS:

Conduct a comprehensive analysis addressing these critical areas:

1. MARKET OPPORTUNITIES
   - New contracting opportunities and procurement vehicles
   - Emerging technology or service demands
   - Set-aside programs and small business opportunities
   - International opportunities and trade implications
   - Public-private partnership potential

2. COMPETITIVE LANDSCAPE SHIFTS
   - Advantages for specific contractor types or sizes
   - New capability requirements and skill demands
   - Incumbent contractor risks and displacement potential
   - Market consolidation or fragmentation trends
   - Barriers to entry changes

3. PROCUREMENT PROCESS CHANGES
   - New acquisition strategies or vehicles
   - Changes to evaluation criteria and selection factors
   - Modified contract types or pricing models
   - Updated security clearance or compliance requirements
   - Streamlined or additional approval processes

4. REGULATORY COMPLIANCE IMPACT
   - New FAR/DFARS updates or interpretations expected
   - Certification and registration requirements
   - Reporting and audit obligations
   - Cybersecurity and data protection mandates
   - Environmental, social, or governance (ESG) requirements

5. FINANCIAL IMPLICATIONS
   - Budget allocation shifts and funding priorities
   - Cost recovery mechanisms and allowable costs
   - Price competitiveness factors
   - Cash flow impact from new payment terms
   - Investment requirements for compliance or capabilities

6. STRATEGIC RECOMMENDATIONS
   - Immediate tactical responses (0-6 months)
   - Medium-term strategic positioning (6-18 months)
   - Long-term capability development (18+ months)
   - Partnership and teaming strategies
   - Risk mitigation and contingency planning

Provide your response in valid JSON format:

{
  "content": "Comprehensive government contracting impact analysis addressing all business implications",
  "keyPoints": [
    "Critical insight 1 with specific contractor implications",
    "Critical insight 2 with market opportunity details",
    "Critical insight 3 with compliance requirements",
    "Critical insight 4 with competitive positioning",
    "Critical insight 5 with timeline and urgency"
  ],
  "confidenceScore": 0.92,
  "businessImplications": {
    "opportunities": [
      "Specific new contracting opportunity with size/scope estimates",
      "Technology or service demand with market potential",
      "Competitive advantage opportunity with positioning strategy",
      "Partnership or teaming opportunity with target organizations"
    ],
    "risks": [
      "Compliance risk with specific mitigation approach",
      "Market disruption risk with adaptation strategy", 
      "Competitive displacement risk with defensive measures",
      "Financial impact risk with cost management approach"
    ],
    "actionItems": [
      "Immediate action (0-30 days): specific step with owner",
      "Short-term action (1-3 months): specific step with resources needed",
      "Medium-term action (3-6 months): specific step with investment required",
      "Long-term action (6+ months): strategic initiative with success metrics"
    ],
    "timeline": "Detailed implementation timeline from EO signing through full market impact, including key milestones and deadlines",
    "budgetImpact": "Specific cost implications including compliance costs, opportunity investments, competitive response investments, and potential ROI",
    "stakeholders": [
      "Primary contractors (Large Business)",
      "Small Business contractors", 
      "Technology integrators",
      "Professional services firms",
      "Federal agencies as customers",
      "Industry associations"
    ]
  }
}`,

  variables: [
    {
      name: 'executiveOrderText',
      description: 'The full text of the Executive Order to analyze for GovCon impact',
      required: true,
      type: 'string'
    }
  ],

  metadata: {
    targetLength: '800-1200 words',
    expectedDuration: '90-120 seconds',
    optimalModels: ['gpt-4o', 'claude-sonnet'],
    costTier: 'premium',
    qualityThreshold: 0.90,
    specialization: 'government_contracting'
  }
}