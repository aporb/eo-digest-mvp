# 🔧 EO Digest API Reference

**Complete API documentation for the EO Digest AI Intelligence Platform**

## 📋 API Overview

The EO Digest platform provides a comprehensive RESTful API for accessing Executive Order data, triggering AI analysis, and managing user accounts. All endpoints are secured with Supabase authentication and implement rate limiting for optimal performance.

### **Base URL**
```
Production: https://eo-digest.vercel.app/api
Development: http://localhost:3000/api
```

### **Authentication**
All API requests require a valid Supabase JWT token in the Authorization header:

```bash
Authorization: Bearer <your_supabase_jwt_token>
```

### **Rate Limiting**
| Endpoint Category | Rate Limit | Window |
|------------------|------------|--------|
| Authentication | 30 requests | 15 minutes |
| Executive Orders | 100 requests | 1 hour |
| AI Analysis | 10 requests | 1 hour |
| Bulk Analysis | 5 requests | 1 hour |

## 🏛️ Executive Orders API

### **List Executive Orders**

```http
GET /api/executive-orders
```

**Description**: Retrieve a paginated list of Executive Orders with filtering and search capabilities.

**Query Parameters**:

| Parameter | Type | Description | Default |
|-----------|------|-------------|---------|
| `page` | integer | Page number (1-based) | 1 |
| `limit` | integer | Items per page (1-100) | 20 |
| `search` | string | Search in title and content | - |
| `president` | string | Filter by president | - |
| `year` | integer | Filter by year | - |
| `sort` | enum | Sort order: `newest`, `oldest`, `title` | `newest` |

**Response**:
```json
{
  "data": [
    {
      "id": "eo-14001",
      "documentNumber": "2021-00123",
      "title": "Executive Order on Advancing Racial Equity",
      "president": "Biden",
      "publicationDate": "2021-01-20T00:00:00.000Z",
      "summary": "Brief summary of the executive order...",
      "fullText": "Full text content of the executive order...",
      "federalRegisterUrl": "https://www.federalregister.gov/documents/...",
      "createdAt": "2021-01-20T12:00:00.000Z",
      "updatedAt": "2021-01-20T12:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "totalPages": 8,
    "hasNext": true,
    "hasPrev": false
  }
}
```

**Example Request**:
```bash
curl -X GET "https://eo-digest.vercel.app/api/executive-orders?search=climate&president=Biden&limit=10" \
  -H "Authorization: Bearer <your_token>"
```

### **Get Executive Order Details**

```http
GET /api/executive-orders/{id}
```

**Description**: Retrieve detailed information about a specific Executive Order.

**Path Parameters**:
- `id` (string, required): Executive Order ID

**Response**:
```json
{
  "id": "eo-14001",
  "documentNumber": "2021-00123",
  "title": "Executive Order on Advancing Racial Equity",
  "president": "Biden",
  "publicationDate": "2021-01-20T00:00:00.000Z",
  "summary": "Brief summary...",
  "fullText": "Complete executive order text...",
  "federalRegisterUrl": "https://www.federalregister.gov/documents/...",
  "sections": [
    {
      "id": "section-1",
      "title": "Policy",
      "content": "Section content...",
      "order": 1
    }
  ],
  "metadata": {
    "wordCount": 2456,
    "pageCount": 8,
    "topics": ["racial equity", "civil rights", "government"],
    "agencies": ["White House", "Department of Justice"]
  },
  "createdAt": "2021-01-20T12:00:00.000Z",
  "updatedAt": "2021-01-20T12:00:00.000Z"
}
```

## 🤖 AI Analysis API

### **Trigger AI Analysis**

```http
POST /api/executive-orders/{id}/analyses
```

**Description**: Initiate AI-powered analysis for a specific Executive Order.

**Path Parameters**:
- `id` (string, required): Executive Order ID

**Request Body**:
```json
{
  "analysisTypes": ["summary", "govcon_impact", "compliance", "policy_analysis", "technical_implementation"],
  "priority": "normal",
  "useCache": true,
  "forceRegenerate": false,
  "preferredProviders": ["openai", "anthropic"],
  "useWorkflowIntegration": true,
  "streamResponse": false
}
```

**Request Schema**:

| Field | Type | Description | Default |
|-------|------|-------------|---------|
| `analysisTypes` | array | Types of analysis to perform | All types |
| `priority` | enum | Processing priority: `low`, `normal`, `high`, `urgent` | `normal` |
| `useCache` | boolean | Use cached results if available | `true` |
| `forceRegenerate` | boolean | Force new analysis even if cached | `false` |
| `preferredProviders` | array | Preferred AI providers | Both |
| `useWorkflowIntegration` | boolean | Use workflow orchestration | `true` |
| `streamResponse` | boolean | Stream analysis results | `false` |

**Response (Workflow Mode)**:
```json
{
  "success": true,
  "message": "AI analysis workflow initiated",
  "type": "ai_workflow",
  "workflow": {
    "workflowId": "wf_abc123",
    "jobId": "job_xyz789",
    "estimatedCompletion": "2024-01-20T12:30:00.000Z",
    "slaDeadline": "2024-01-20T12:30:00.000Z"
  },
  "executiveOrder": {
    "id": "eo-14001",
    "title": "Executive Order on Advancing Racial Equity",
    "documentNumber": "2021-00123"
  },
  "instructions": {
    "checkStatus": "/api/ai/analyze?jobId=job_xyz789",
    "getResults": "/api/executive-orders/eo-14001/analyses"
  }
}
```

### **Get Analysis Results**

```http
GET /api/executive-orders/{id}/analyses
```

**Description**: Retrieve AI analysis results for an Executive Order.

**Path Parameters**:
- `id` (string, required): Executive Order ID

**Query Parameters**:
- `type` (string, optional): Filter by analysis type

**Response**:
```json
{
  "success": true,
  "data": {
    "executiveOrder": {
      "id": "eo-14001",
      "title": "Executive Order on Advancing Racial Equity"
    },
    "analyses": [
      {
        "id": "analysis_123",
        "analysisType": "summary",
        "content": "This Executive Order establishes...",
        "keyPoints": [
          "Establishes racial equity as a priority",
          "Creates new oversight mechanisms",
          "Requires agency reporting"
        ],
        "businessImplications": {
          "opportunities": [
            "New contracting opportunities in equity consulting",
            "Compliance service market growth"
          ],
          "risks": [
            "New compliance requirements",
            "Potential penalties for non-compliance"
          ],
          "actionItems": [
            "Review current diversity practices",
            "Update contracting procedures"
          ]
        },
        "complianceRequirements": {
          "mandatory": [
            "Submit equity action plan within 100 days",
            "Conduct bias audit of AI systems"
          ],
          "deadlines": [
            {
              "requirement": "Equity action plan submission",
              "deadline": "2021-04-30T23:59:59.000Z"
            }
          ]
        },
        "aiModel": "gpt-4",
        "confidenceScore": 0.95,
        "processingTimeMs": 45000,
        "humanReviewed": false,
        "createdAt": "2021-01-20T12:15:00.000Z"
      }
    ]
  }
}
```

### **Analysis Status Check**

```http
GET /api/ai/analysis-status/{jobId}
```

**Description**: Check the status of an ongoing AI analysis job.

**Path Parameters**:
- `jobId` (string, required): Analysis job ID

**Response**:
```json
{
  "success": true,
  "data": {
    "jobId": "job_xyz789",
    "status": "processing",
    "progress": 60,
    "estimatedCompletion": "2024-01-20T12:30:00.000Z",
    "currentStep": "policy_analysis",
    "completedSteps": ["summary", "govcon_impact"],
    "remainingSteps": ["compliance", "technical_implementation"],
    "results": {
      "summary": {
        "status": "completed",
        "confidence": 0.95
      },
      "govcon_impact": {
        "status": "completed",
        "confidence": 0.92
      }
    }
  }
}
```

## 🔄 Bulk Analysis API

### **Initiate Bulk Analysis**

```http
POST /api/ai/bulk-analyze
```

**Description**: Process multiple Executive Orders in a single batch operation.

**Request Body**:
```json
{
  "executiveOrders": [
    {
      "id": "eo-14001",
      "title": "Executive Order on Advancing Racial Equity",
      "priority": "high"
    },
    {
      "id": "eo-14002",
      "priority": "normal"
    }
  ],
  "analysisTypes": ["summary", "govcon_impact", "compliance"],
  "batchOptions": {
    "priority": "normal",
    "maxConcurrency": 5,
    "timeoutPerEO": 300000,
    "costBudget": 50.00,
    "failureStrategy": "continue"
  },
  "delivery": {
    "format": "json",
    "webhook": "https://your-app.com/webhook/bulk-analysis",
    "email": "user@example.com"
  }
}
```

**Response**:
```json
{
  "success": true,
  "batch": {
    "id": "batch_abc123",
    "status": "processing",
    "progress": {
      "completed": 0,
      "processing": 2,
      "pending": 8,
      "failed": 0
    },
    "executiveOrders": 10,
    "estimates": {
      "totalCost": 45.50,
      "processingTime": "25 minutes",
      "completionTime": "2024-01-20T13:00:00.000Z"
    },
    "startedAt": "2024-01-20T12:35:00.000Z",
    "estimatedCompletion": "2024-01-20T13:00:00.000Z"
  },
  "tracking": {
    "statusUrl": "/api/ai/bulk-analyze?batchId=batch_abc123",
    "websocketUrl": "/api/ws/bulk-analysis?batchId=batch_abc123"
  }
}
```

### **Get Bulk Analysis Status**

```http
GET /api/ai/bulk-analyze?batchId={batchId}
```

**Description**: Check the status of a bulk analysis batch.

**Query Parameters**:
- `batchId` (string, required): Batch ID

**Response**:
```json
{
  "id": "batch_abc123",
  "status": "completed",
  "progress": {
    "completed": 10,
    "processing": 0,
    "pending": 0,
    "failed": 0
  },
  "results": {
    "totalAnalyses": 30,
    "successRate": 100,
    "averageConfidence": 0.94,
    "totalCost": 43.20,
    "processingTime": "22 minutes"
  },
  "executiveOrders": [
    {
      "id": "eo-14001",
      "status": "completed",
      "analyses": 3,
      "averageConfidence": 0.96
    }
  ],
  "completedAt": "2024-01-20T12:57:00.000Z"
}
```

## 👤 User Management API

### **Get User Profile**

```http
GET /api/auth/user
```

**Description**: Retrieve the current user's profile and subscription information.

**Response**:
```json
{
  "id": "user_123",
  "email": "user@example.com",
  "subscriptionTier": "pro",
  "organization": "Acme Government Solutions",
  "emailVerified": true,
  "lastLogin": "2024-01-20T12:00:00.000Z",
  "createdAt": "2024-01-01T00:00:00.000Z",
  "preferences": {
    "notifications": {
      "analysisComplete": true,
      "weeklyDigest": true,
      "newExecutiveOrders": false
    },
    "content": {
      "analysisTypes": ["summary", "govcon_impact"],
      "complexityLevel": "detailed"
    }
  },
  "subscription": {
    "id": "sub_456",
    "tier": "pro",
    "status": "active",
    "currentPeriodStart": "2024-01-01T00:00:00.000Z",
    "currentPeriodEnd": "2024-02-01T00:00:00.000Z",
    "usage": {
      "analysesThisMonth": 45,
      "analysesLimit": 100
    }
  }
}
```

### **Update User Profile**

```http
PUT /api/auth/user
```

**Description**: Update user profile information and preferences.

**Request Body**:
```json
{
  "organization": "Updated Organization Name",
  "notificationPreferences": {
    "analysisComplete": true,
    "weeklyDigest": false,
    "newExecutiveOrders": true
  },
  "contentPreferences": {
    "analysisTypes": ["summary", "compliance", "technical_implementation"],
    "complexityLevel": "detailed"
  }
}
```

**Response**:
```json
{
  "id": "user_123",
  "email": "user@example.com",
  "subscriptionTier": "pro",
  "organization": "Updated Organization Name",
  "preferences": {
    "notifications": {
      "analysisComplete": true,
      "weeklyDigest": false,
      "newExecutiveOrders": true
    },
    "content": {
      "analysisTypes": ["summary", "compliance", "technical_implementation"],
      "complexityLevel": "detailed"
    }
  }
}
```

## 📊 Analytics API

### **Get Analysis Statistics**

```http
GET /api/analyses
```

**Description**: Retrieve analytics and statistics about AI analyses.

**Query Parameters**:

| Parameter | Type | Description | Default |
|-----------|------|-------------|---------|
| `page` | integer | Page number | 1 |
| `limit` | integer | Items per page (1-100) | 20 |
| `executiveOrderId` | string | Filter by EO ID | - |
| `analysisType` | string | Filter by analysis type | - |
| `aiModel` | string | Filter by AI model | - |
| `minConfidence` | number | Minimum confidence score (0-1) | - |

**Response**:
```json
{
  "data": [
    {
      "id": "analysis_123",
      "executiveOrderId": "eo-14001",
      "analysisType": "summary",
      "aiModel": "gpt-4",
      "confidenceScore": 0.95,
      "processingTimeMs": 45000,
      "createdAt": "2024-01-20T12:00:00.000Z",
      "executiveOrder": {
        "id": "eo-14001",
        "documentNumber": "2021-00123",
        "title": "Executive Order on Advancing Racial Equity",
        "president": "Biden"
      },
      "analytics": {
        "views": 156,
        "shares": 23,
        "feedbackScore": 4.8
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1250,
    "totalPages": 63,
    "hasNext": true,
    "hasPrev": false
  }
}
```

## 🔍 Quality Review API

### **Submit Analysis Review**

```http
POST /api/ai/quality/review
```

**Description**: Submit a human review for an AI analysis result.

**Request Body**:
```json
{
  "jobId": "analysis_123",
  "analysisType": "summary",
  "review": {
    "rating": 4,
    "feedback": "Excellent analysis with comprehensive coverage of key points. Minor suggestion to expand on compliance timeline.",
    "corrections": {
      "content": "Updated content with corrections...",
      "keyPoints": ["Corrected key point 1", "Additional key point"]
    },
    "tags": ["high-quality", "comprehensive", "actionable"],
    "recommendedActions": ["approve"]
  },
  "metadata": {
    "reviewerRole": "subject_matter_expert",
    "timeSpent": 900,
    "difficulty": "medium",
    "confidence": 0.95
  }
}
```

**Response**:
```json
{
  "success": true,
  "review": {
    "id": "review_456",
    "status": "completed",
    "rating": 4,
    "submittedAt": "2024-01-20T12:30:00.000Z",
    "impact": "quality_improvement"
  },
  "analysis": {
    "id": "analysis_123",
    "updatedQuality": 4.2
  },
  "nextSteps": []
}
```

## ⚡ WebSocket API

### **Real-time Analysis Updates**

**Connection**: `wss://eo-digest.vercel.app/api/ws/analysis?jobId={jobId}`

**Description**: Receive real-time updates for analysis progress.

**Message Types**:

```json
// Progress Update
{
  "type": "progress",
  "jobId": "job_xyz789",
  "progress": 75,
  "currentStep": "compliance",
  "estimatedCompletion": "2024-01-20T12:30:00.000Z"
}

// Step Completion
{
  "type": "step_complete",
  "jobId": "job_xyz789",
  "step": "summary",
  "result": {
    "confidence": 0.95,
    "wordCount": 245
  }
}

// Analysis Complete
{
  "type": "complete",
  "jobId": "job_xyz789",
  "results": {
    "totalAnalyses": 5,
    "averageConfidence": 0.93,
    "processingTime": "3m 45s"
  }
}

// Error
{
  "type": "error",
  "jobId": "job_xyz789",
  "error": "Analysis timeout",
  "code": "TIMEOUT_ERROR"
}
```

## 🛠️ Error Handling

### **Standard Error Response**

```json
{
  "error": "Error Type",
  "message": "Detailed error message",
  "code": "ERROR_CODE",
  "timestamp": "2024-01-20T12:00:00.000Z",
  "details": {
    "field": "Specific error details"
  }
}
```

### **HTTP Status Codes**

| Status | Description | Common Causes |
|--------|-------------|---------------|
| 200 | Success | Request completed successfully |
| 201 | Created | Resource created successfully |
| 202 | Accepted | Async operation started |
| 400 | Bad Request | Invalid request data or parameters |
| 401 | Unauthorized | Missing or invalid authentication |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Resource does not exist |
| 409 | Conflict | Resource already exists or conflicting state |
| 429 | Rate Limited | Too many requests |
| 500 | Server Error | Internal server error |
| 503 | Service Unavailable | External service unavailable |

### **Common Error Codes**

| Code | Description | Resolution |
|------|-------------|------------|
| `INVALID_TOKEN` | JWT token is invalid or expired | Refresh authentication token |
| `RATE_LIMIT_EXCEEDED` | API rate limit exceeded | Wait and retry with exponential backoff |
| `ANALYSIS_NOT_FOUND` | Analysis job or result not found | Verify job ID and ensure analysis completed |
| `INSUFFICIENT_CREDITS` | Not enough credits for operation | Upgrade subscription or purchase credits |
| `AI_PROVIDER_ERROR` | AI service unavailable | Retry with different provider or try later |
| `VALIDATION_ERROR` | Request data validation failed | Check request format and required fields |

## 📞 API Support

- **Documentation**: Comprehensive API guides and examples
- **Rate Limits**: Generous limits with upgrade options
- **Status Page**: Real-time API status and performance metrics
- **Support**: Priority support for API users

## 🔗 SDKs and Integration

### **Official SDKs** (Planned)
- JavaScript/TypeScript SDK
- Python SDK
- curl examples and Postman collection

### **Integration Examples**
- Webhook implementation guides
- Authentication setup tutorials
- Common use case implementations

---

**For additional support or custom integrations, contact our API team.**