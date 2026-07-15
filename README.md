# Zamazon Identity Reconciliation Service

A production-quality REST service designed to reconcile customer identities across orders by matching overlapping `email` and `phoneNumber` fields.

---

## Technical Stack
- **Runtime**: Node.js + TypeScript (Express)
- **Database**: PostgreSQL
- **ORM**: Prisma ORM
- **Containerization**: Docker & Docker Compose

---

## Project Structure
```
├── prisma/
│   └── schema.prisma          # Database schema and indexes
├── src/
│   ├── app.ts                 # Express application configuration
│   ├── index.ts               # HTTP Server listener entrypoint
│   ├── db/
│   │   └── prisma.ts          # Singleton PrismaClient
│   ├── types/
│   │   └── contact.types.ts   # Shared typescript interfaces
│   ├── repositories/
│   │   └── contact.repository.ts # Repository layer managing DB writes/reads
│   ├── services/
│   │   └── identity.service.ts # Core identity reconciliation service logic
│   └── routes/
│       └── identify.route.ts  # Express route for POST /identify with validation
├── Dockerfile                 # Multi-stage production container config
├── docker-compose.yml         # Dev/Prod orchestration
└── README.md
```

---

## Setup & Running Locally

### Prerequisites
- [Docker](https://www.docker.com/) and Docker Compose installed.
- (Optional for local development) Node.js v20+ and npm installed.

### 1. Launch with Docker Compose
Run the entire service (Database migrations + Express API + PostgreSQL) in one command:
```bash
docker-compose up --build
```
The API will be available at `http://localhost:3000`.

---

## Example cURL Requests

Here are commands to demonstrate and verify each of the 5 behaviors of the identity reconciliation service.

### 1. New Primary Contact
Create a completely new customer identity.
```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "lorraine@bttf.com", "phoneNumber": "123456"}'
```
**Expected Response:**
```json
{
  "contact": {
    "primaryContactId": 1,
    "emails": ["lorraine@bttf.com"],
    "phoneNumbers": ["123456"],
    "secondaryContactIds": []
  }
}
```

### 2. New Secondary Contact (Partial Match)
Provide an overlapping email but a new phone number. It links to the primary contact.
```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "lorraine@bttf.com", "phoneNumber": "789012"}'
```
**Expected Response:**
```json
{
  "contact": {
    "primaryContactId": 1,
    "emails": ["lorraine@bttf.com"],
    "phoneNumbers": ["123456", "789012"],
    "secondaryContactIds": [2]
  }
}
```

### 3. Primary Merge (Two separate primaries bridged)
Create another primary contact first:
```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "george@bttf.com", "phoneNumber": "999999"}'
```
Bridge them using a request containing one field from the first identity (`lorraine@bttf.com`) and another from the second (`999999`). The older primary (Lorraine: ID 1) wins, and George (ID 3) is demoted to secondary:
```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "lorraine@bttf.com", "phoneNumber": "999999"}'
```
**Expected Response:**
```json
{
  "contact": {
    "primaryContactId": 1,
    "emails": ["lorraine@bttf.com", "george@bttf.com"],
    "phoneNumbers": ["123456", "789012", "999999"],
    "secondaryContactIds": [2, 3]
  }
}
```

### 4. No-Op (Retry / Idempotency)
Replaying the exact same request should yield the exact same response without creating new rows.
```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "lorraine@bttf.com", "phoneNumber": "789012"}'
```
**Expected Response:**
Same as step 2, confirming no duplicate entries were created.

### 5. Bad Request (Validation Error)
Send an empty request body.
```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{}'
```
**Expected Response:** (Status Code: `400 Bad Request`)
```json
{
  "error": "Either email or phoneNumber must be provided"
}
```
