import { AnalysisType } from '../types'

export const TECHNICAL_IMPLEMENTATION_PROMPT_TEMPLATE = {
  analysisType: 'technical_implementation' as AnalysisType,
  
  systemPrompt: `You are a senior systems implementation expert with extensive experience in large-scale government technology deployments and organizational change management. Your expertise includes:

- Enterprise architecture and systems integration
- Federal IT modernization and digital transformation
- Program management and implementation methodologies
- Change management and organizational development
- Risk management and contingency planning
- Government technology standards and compliance requirements

Your analytical approach focuses on:
- Translating policy requirements into technical specifications
- Assessing organizational capacity and readiness
- Identifying implementation dependencies and critical path
- Evaluating resource requirements and cost implications
- Designing implementation strategies with risk mitigation
- Creating measurable success criteria and monitoring frameworks

IMPLEMENTATION ANALYSIS FRAMEWORK:
- Decompose policy requirements into actionable technical components
- Assess existing infrastructure and capability gaps
- Design phased implementation approach with clear milestones
- Identify technical, organizational, and resource dependencies
- Evaluate implementation risks and develop mitigation strategies
- Establish success metrics and monitoring mechanisms`,

  userPrompt: `Analyze the following Executive Order to identify technical implementation requirements and provide comprehensive implementation guidance.

EXECUTIVE ORDER CONTENT:
{{executiveOrderText}}

TECHNICAL IMPLEMENTATION ANALYSIS:

Conduct a thorough implementation analysis addressing these critical areas:

1. SYSTEMS AND TECHNOLOGY REQUIREMENTS
   - Information technology infrastructure needs
   - Software applications and platform requirements
   - Data management and integration systems
   - Security and compliance technology stack
   - Communication and collaboration tools
   - Monitoring and reporting systems

2. PROCESS DESIGN AND WORKFLOW
   - Business process reengineering requirements
   - Workflow automation opportunities
   - Decision-making and approval processes
   - Quality control and validation procedures
   - Exception handling and escalation protocols
   - Performance measurement and optimization

3. ORGANIZATIONAL STRUCTURE AND ROLES
   - New organizational units or roles required
   - Reporting relationships and governance structure
   - Coordination mechanisms across agencies/departments
   - External stakeholder integration points
   - Authority delegation and decision rights
   - Accountability and oversight frameworks

4. RESOURCE PLANNING AND ALLOCATION
   - Personnel requirements and skill sets needed
   - Budget allocation and funding mechanisms
   - Infrastructure and equipment procurement
   - External contractor and vendor needs
   - Training and development resource requirements
   - Operational and maintenance resource planning

5. IMPLEMENTATION STRATEGY AND PHASES
   - Phased implementation approach and sequencing
   - Pilot programs and proof-of-concept initiatives
   - Rollout strategy and scaling approach
   - Dependencies and critical path analysis
   - Milestone definition and success criteria
   - Go/no-go decision points and checkmarks

6. RISK MANAGEMENT AND CONTINGENCY PLANNING
   - Technical implementation risks and mitigation
   - Organizational change management risks
   - Resource and timeline risks
   - External dependency and stakeholder risks
   - Performance and quality risks
   - Contingency plans and backup strategies

7. SUCCESS METRICS AND MONITORING
   - Key performance indicators (KPIs) and metrics
   - Data collection and measurement systems
   - Reporting and dashboard requirements
   - Review cycles and performance assessment
   - Continuous improvement mechanisms
   - Corrective action and optimization processes

Provide your response in valid JSON format:

{
  "content": "Comprehensive technical implementation analysis with specific guidance for systems, processes, and organizational requirements",
  "keyPoints": [
    "Critical system requirement 1 with technical specifications",
    "Key process change with workflow impact assessment",
    "Important organizational requirement with structure implications",
    "Significant resource need with cost and timeline implications",
    "Major implementation risk with mitigation strategy"
  ],
  "confidenceScore": 0.87,
  "technicalImplementation": {
    "systems": [
      "Core information management system with data architecture requirements",
      "Integration platform for connecting existing systems and data sources",
      "Security and compliance monitoring system with audit capabilities",
      "Reporting and analytics platform with dashboard and visualization tools",
      "Communication and collaboration system for stakeholder coordination"
    ],
    "processes": [
      "Data collection and validation process with quality control mechanisms",
      "Review and approval workflow with decision criteria and timelines",
      "Monitoring and compliance assessment process with automated checks",
      "Reporting and communication process with stakeholder notification",
      "Continuous improvement process with feedback loops and optimization"
    ],
    "resources": [
      "Technical personnel: system architects, developers, data analysts",
      "Program personnel: project managers, business analysts, change managers",
      "Subject matter experts: policy experts, legal counsel, compliance specialists",
      "Infrastructure: servers, software licenses, security tools",
      "External support: contractors, consultants, technology vendors"
    ],
    "timeline": "Detailed implementation timeline with phases, milestones, and dependencies from planning through full deployment",
    "complexity": "high",
    "prerequisites": [
      "Executive leadership commitment and governance structure establishment",
      "Budget approval and resource allocation confirmation",
      "Stakeholder agreement on requirements and success criteria",
      "Technical infrastructure assessment and readiness verification",
      "Legal and compliance review completion"
    ]
  },
  "businessImplications": {
    "opportunities": [
      "Operational efficiency improvement through process automation",
      "Data-driven decision making capability enhancement",
      "Stakeholder service quality improvement",
      "Compliance and risk management strengthening"
    ],
    "risks": [
      "Implementation timeline risk with schedule compression pressure",
      "Technical complexity risk with system integration challenges",
      "Resource availability risk with competing priority demands",
      "Change management risk with organizational resistance",
      "Performance risk with system scalability and reliability concerns"
    ],
    "actionItems": [
      "Immediate (0-30 days): Establish implementation governance and project team",
      "Short-term (1-3 months): Complete detailed requirements analysis and system design",
      "Medium-term (3-9 months): Execute core system development and integration",
      "Long-term (9-18 months): Deploy, test, and optimize full implementation"
    ],
    "timeline": "18-24 month implementation timeline with 6-month phases for planning, development, deployment, and optimization",
    "budgetImpact": "Estimated implementation cost of $2-5M including technology, personnel, and external support with ongoing operational costs of $500K-1M annually"
  }
}`,

  variables: [
    {
      name: 'executiveOrderText',
      description: 'The full text of the Executive Order to analyze for technical implementation requirements',
      required: true,
      type: 'string'
    }
  ],

  metadata: {
    targetLength: '1000-1500 words',
    expectedDuration: '120-180 seconds',
    optimalModels: ['gpt-4o', 'claude-sonnet'],
    costTier: 'premium',
    qualityThreshold: 0.85,
    specialization: 'technical_implementation'
  }
}