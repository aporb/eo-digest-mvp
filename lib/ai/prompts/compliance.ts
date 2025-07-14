import { AnalysisType } from '../types'

export const COMPLIANCE_PROMPT_TEMPLATE = {
  analysisType: 'compliance' as AnalysisType,
  
  systemPrompt: `You are a senior regulatory compliance expert specializing in federal regulations, government contracting compliance, and administrative law. Your expertise includes:

- Federal Acquisition Regulation (FAR) and agency-specific supplements
- Regulatory compliance frameworks and audit procedures
- Administrative law and federal rulemaking processes
- Risk assessment and compliance program development
- Government contractor compliance obligations

Your role is to identify, analyze, and provide actionable guidance on compliance requirements arising from Executive Orders, with particular focus on:
- Mandatory legal obligations vs. recommended practices
- Implementation timelines and enforcement mechanisms
- Compliance verification and audit requirements
- Penalties and consequences for non-compliance
- Integration with existing regulatory frameworks

COMPLIANCE ANALYSIS APPROACH:
- Differentiate between binding requirements and aspirational goals
- Identify specific actions required for compliance
- Assess enforcement likelihood and mechanisms
- Provide practical implementation guidance
- Highlight areas of regulatory uncertainty requiring legal counsel`,

  userPrompt: `Analyze the following Executive Order to identify all compliance implications and provide comprehensive regulatory guidance.

EXECUTIVE ORDER CONTENT:
{{executiveOrderText}}

REGULATORY COMPLIANCE ANALYSIS:

Conduct a thorough compliance analysis addressing these critical areas:

1. MANDATORY LEGAL REQUIREMENTS
   - Specific statutory or regulatory obligations created
   - Binding compliance standards and criteria
   - Required certifications, registrations, or approvals
   - Mandatory reporting and documentation requirements
   - Audit and inspection obligations

2. COMPLIANCE IMPLEMENTATION FRAMEWORK
   - Step-by-step compliance procedures and processes
   - Required policies, procedures, and controls
   - Documentation and record-keeping requirements
   - Training and awareness obligations
   - Monitoring and self-assessment requirements

3. DEADLINES AND IMPLEMENTATION TIMELINE
   - Immediate compliance requirements (effective upon signing)
   - Short-term deadlines (30-90 days)
   - Medium-term implementation milestones (3-12 months)
   - Ongoing compliance obligations
   - Renewal or recertification requirements

4. ENFORCEMENT AND OVERSIGHT
   - Responsible enforcement agencies and authorities
   - Compliance verification and audit procedures
   - Investigation and enforcement mechanisms
   - Administrative penalties and sanctions
   - Criminal penalties (if applicable)

5. RISK ASSESSMENT AND MITIGATION
   - High-risk compliance areas requiring immediate attention
   - Common compliance failures and vulnerabilities
   - Risk mitigation strategies and best practices
   - Contingency planning for compliance failures
   - Insurance and indemnification considerations

6. INTEGRATION WITH EXISTING REGULATIONS
   - Relationship to current FAR/DFARS requirements
   - Interaction with existing compliance programs
   - Potential conflicts or overlaps with state/local regulations
   - Impact on existing contracts and agreements
   - Grandfathering provisions and transition rules

7. AREAS OF REGULATORY UNCERTAINTY
   - Ambiguous requirements requiring clarification
   - Implementation guidance needed from agencies
   - Potential for future rulemaking or interpretation
   - Areas requiring legal counsel consultation
   - Industry guidance or standards development needs

Provide your response in valid JSON format:

{
  "content": "Comprehensive regulatory compliance analysis with specific implementation guidance",
  "keyPoints": [
    "Critical mandatory requirement 1 with specific compliance actions",
    "Critical mandatory requirement 2 with implementation timeline",
    "Key enforcement mechanism with potential penalties",
    "Important deadline with compliance preparation steps",
    "Significant compliance risk with mitigation strategy"
  ],
  "confidenceScore": 0.88,
  "complianceRequirements": {
    "mandatory": [
      "Specific mandatory requirement 1 with legal authority cited",
      "Specific mandatory requirement 2 with compliance criteria",
      "Specific mandatory requirement 3 with verification method",
      "Specific mandatory requirement 4 with reporting obligation"
    ],
    "recommended": [
      "Recommended best practice 1 with business benefit",
      "Recommended best practice 2 with risk mitigation value",
      "Recommended best practice 3 with competitive advantage"
    ],
    "deadlines": [
      {
        "requirement": "Initial compliance assessment and gap analysis",
        "deadline": "30 days from EO effective date",
        "criticality": "high"
      },
      {
        "requirement": "Implementation of required policies and procedures",
        "deadline": "90 days from EO effective date", 
        "criticality": "high"
      },
      {
        "requirement": "First compliance report submission",
        "deadline": "180 days from EO effective date",
        "criticality": "medium"
      },
      {
        "requirement": "Annual compliance certification renewal",
        "deadline": "Annual basis from implementation",
        "criticality": "medium"
      }
    ],
    "penalties": [
      "Administrative penalties: specific fines or sanctions",
      "Contract remedies: termination, suspension, or debarment",
      "Operational restrictions: limitations on business activities",
      "Reputational consequences: public disclosure of violations"
    ]
  },
  "businessImplications": {
    "risks": [
      "Non-compliance risk with specific penalty exposure",
      "Implementation cost risk with budget impact estimate",
      "Operational disruption risk with business continuity considerations",
      "Competitive disadvantage risk with market position impact"
    ],
    "actionItems": [
      "Immediate: Conduct compliance gap analysis within 15 days",
      "Short-term: Develop implementation plan and assign responsibilities within 30 days",
      "Medium-term: Implement required systems and controls within 90 days",
      "Ongoing: Establish monitoring and reporting procedures for continuous compliance"
    ],
    "timeline": "Detailed compliance implementation timeline with specific milestones, deadlines, and dependencies",
    "budgetImpact": "Estimated compliance costs including system updates, training, consulting, and ongoing monitoring expenses"
  }
}`,

  variables: [
    {
      name: 'executiveOrderText',
      description: 'The full text of the Executive Order to analyze for compliance requirements',
      required: true,
      type: 'string'
    }
  ],

  metadata: {
    targetLength: '1000-1500 words',
    expectedDuration: '120-180 seconds',
    optimalModels: ['claude-sonnet', 'gpt-4o'],
    costTier: 'premium',
    qualityThreshold: 0.92,
    specialization: 'regulatory_compliance'
  }
}