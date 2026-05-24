# BookingService Backend Architecture & Flow Documentation

## Table of Contents
1. [Overview](#overview)
2. [Entry Point & Application Bootstrap](#entry-point--application-bootstrap)
3. [Architecture Layers](#architecture-layers)
4. [Security Layer](#security-layer)
5. [Request Flow](#request-flow)
6. [API Endpoints](#api-endpoints)
7. [Data Models](#data-models)
8. [Cross-Service Communication](#cross-service-communication)
9. [Audit & Logging](#audit--logging)
10. [Database Configuration](#database-configuration)
11. [Service Registry Integration](#service-registry-integration)

---

## Overview

**BookingService** is a Spring Boot 4.0.5 microservice within the CargoRoute platform that manages booking lifecycle operations. It handles booking creation, status updates, retrieval, and integration with other services like notifications, tasks, and audit logging.

### Technology Stack
- **Framework**: Spring Boot 4.0.5
- **Language**: Java 17
- **Database**: MySQL (JDBC)
- **ORM**: Spring Data JPA (Hibernate)
- **Authentication**: JWT (JSON Web Tokens) with Spring Security
- **Service Discovery**: Netflix Eureka
- **Inter-service Communication**: RestTemplate (Load Balanced)
- **Build Tool**: Maven
- **Port**: 7070

---

## Entry Point & Application Bootstrap

### Main Application Class
**File**: `BookingServiceApplication.java`

```java
@SpringBootApplication
@EnableDiscoveryClient
public class BookingServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(BookingServiceApplication.class, args);
    }

    @Bean
    @LoadBalanced
    public RestTemplate getRestTemplate() {
        return new RestTemplate();
    }
}
```

### Startup Sequence

1. **Spring Boot Initialization**
   - Starts on port `7070`
   - Loads `application.yml` configuration
   - Scans classpath for Spring components

2. **Eureka Registration**
   - `@EnableDiscoveryClient` enables service discovery
   - Registers with Eureka server at `http://localhost:8761/eureka`
   - Sets up client-side load balancing with `@LoadBalanced` RestTemplate

3. **Database Connection**
   - Connects to MySQL at `jdbc:mysql://localhost:3306/cargoroute`
   - Hibernate DDL mode set to `update` (auto-creates/updates schema)

4. **Security Configuration**
   - Spring Security filters are initialized
   - JWT filter is registered before `UsernamePasswordAuthenticationFilter`

5. **Bean Initialization**
   - Service implementations are instantiated
   - Repository beans created (JPA)
   - Security components loaded (JWT utilities, filters)
   - AOP aspect for auditing is wired

---

## Architecture Layers

The BookingService follows a **layered architecture** with clear separation of concerns:

```
┌─────────────────────────────────────────────────────────────┐
│                    API Layer (Controllers)                  │
│            BookingController | ShipperController            │
└───────────────────┬─────────────────────────────────────────┘
                    │
┌───────────────────▼─────────────────────────────────────────┐
│                 Security Layer (Filters)                    │
│    JwtFilter → Authentication → SecurityContext             │
└───────────────────┬─────────────────────────────────────────┘
                    │
┌───────────────────▼─────────────────────────────────────────┐
│          Business Logic Layer (Services)                    │
│  BookingServiceImpl | ShipperServiceImpl | Audit Aspect      │
└───────────────────┬─────────────────────────────────────────┘
                    │
┌───────────────────▼─────────────────────────────────────────┐
│           Data Access Layer (Repositories)                  │
│  BookingRepository | ShipperRepository (JPA)                │
└───────────────────┬─────────────────────────────────────────┘
                    │
┌───────────────────▼─────────────────────────────────────────┐
│                 Database Layer (MySQL)                      │
│            cargoroute Database (Hibernate ORM)              │
└─────────────────────────────────────────────────────────────┘
```

### Layer Responsibilities

| Layer | Components | Responsibility |
|-------|-----------|-----------------|
| **API** | Controllers | Handle HTTP requests, route to services, return responses |
| **Security** | JwtFilter, SecurityConfig | Authenticate requests, enforce authorization, manage contexts |
| **Business Logic** | ServiceImpl, Aspect | Implement core functionality, audit operations, validate data |
| **Data Access** | Repository interfaces | Query database, perform CRUD operations |
| **Database** | MySQL + JPA | Persist and retrieve data |

---

## Security Layer

### JWT-Based Authentication

#### 1. **JwtUtil Component**
**File**: `security/JwtUtil.java`

**Responsibilities**:
- Generate JWT tokens with claims (username, role, userId)
- Extract claims from tokens (username, role, userId)
- Sign tokens using HS256 algorithm
- Handle token parsing and validation

**Key Methods**:
```java
String generateToken(String username, String role, Long userId)
    // Token expires in 10 hours
    // Claims: subject (username), role, userId
    // Signing: HS256 with secret key

String extractUsername(String token)
    // Extracts the subject (username) from token claims

String extractRole(String token)
    // Extracts the "role" claim from token

Long extractUserId(String token)
    // Extracts the "userId" claim from token (used for audit tracking)
```

**Token Structure**:
```
Header: { "alg": "HS256", "typ": "JWT" }
Payload: {
    "sub": "username",
    "role": "SHIPPER|ADMIN|DISPATCHER|DRIVER",
    "userId": 123,
    "iat": 1715000000000,
    "exp": 1715036000000  (10 hours from issuance)
}
Signature: HMAC256(Header.Payload, secret)
```

#### 2. **JwtFilter Component**
**File**: `security/JwtFilter.java`

**Responsibilities**:
- Intercepts incoming HTTP requests
- Extracts JWT token from `Authorization: Bearer <token>` header
- Validates and parses JWT
- Sets up Spring Security context with authenticated user
- Stores user context in request attributes for audit logging

**Filter Chain Position**: Before `UsernamePasswordAuthenticationFilter`

**Execution Flow**:
```
1. Extract Authorization header
2. Check if it starts with "Bearer "
3. Extract token (substring after "Bearer ")
4. Parse token using JwtUtil
5. On success:
   - Extract username, role, userId
   - Set request attributes: userId, userName
   - Create UsernamePasswordAuthenticationToken
   - Set authorities: ROLE_<UPPERCASE_ROLE>
   - Store in SecurityContextHolder
6. On failure:
   - Catch JwtException
   - Clear SecurityContext
   - Continue filter chain
```

#### 3. **SecurityConfig Configuration**
**File**: `security/SecurityConfig.java`

**Key Security Policies**:

```
┌─────────────────────────────────────────────────────────────┐
│                  Endpoint Authorization Rules               │
├─────────────────────────────────────────────────────────────┤
│ /cargoRoute/booking/**                                      │
│ → permitAll() - PUBLIC (no authentication required)         │
│ (Allows service-to-service calls without JWT)              │
│                                                             │
│ /cargoRoute/shipper/**                                      │
│ → hasAnyRole('ADMIN', 'SHIPPER') - PROTECTED               │
│                                                             │
│ All other endpoints                                         │
│ → authenticated() - Requires JWT authentication             │
└─────────────────────────────────────────────────────────────┘
```

**Security Features**:
- CSRF protection: **DISABLED** (stateless API, uses JWT)
- Method-level security: **ENABLED** via `@PreAuthorize`
- Password encoding: **BCrypt** (for future user credential management)
- Filter chain: **JwtFilter before UsernamePasswordAuthenticationFilter**

#### 4. **Role-Based Access Control (RBAC)**

**Available Roles**:
- `ADMIN` - System administrators, full access
- `SHIPPER` - Creates and manages their own bookings
- `DISPATCHER` - Updates booking status during dispatch
- `DRIVER` - Updates booking status during delivery
- `FLEETMANAGER` - Manages fleet resources
- `WAREHOUSEMANAGER` - Manages warehouse operations
- `BILLINGCLERK` - Processes billing
- `ANALYST` - Data analysis and reporting

**Endpoint-Level Authorization**:
```java
@PreAuthorize("hasAnyRole('SHIPPER','ADMIN')")
POST /cargoRoute/booking/addBooking
// Only SHIPPER or ADMIN can create bookings

@PreAuthorize("hasAnyRole('DISPATCHER','DRIVER')")
PATCH /cargoRoute/booking/updateBookingStatus/{id}
// Only DISPATCHER or DRIVER can update booking status

@PreAuthorize("hasRole('ADMIN')")
POST /cargoRoute/shipper/addShipper
// Only ADMIN can create shippers
```

---

## Request Flow

### Complete Request-Response Lifecycle

```
┌─────────────────────────────────────────────────────────────────┐
│                      CLIENT REQUEST                             │
│  POST /cargoRoute/booking/addBooking                            │
│  Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...│
│  Content-Type: application/json                                │
│  { "shipper": {...}, "originSiteID": 1, ... }                 │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│         1. SERVLET CONTAINER                                    │
│         HttpServletRequest created                              │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│         2. JWT FILTER (JwtFilter)                               │
│         ✓ Extract "Authorization" header                        │
│         ✓ Extract token after "Bearer "                         │
│         ✓ Parse JWT (extract username, role, userId)           │
│         ✓ Set request attributes: userId, userName             │
│         ✓ Create Authentication object                         │
│         ✓ Store in SecurityContextHolder                       │
│         ✓ Continue filter chain                                │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│    3. SPRING SECURITY FILTER CHAIN                              │
│    ✓ Check @PreAuthorize annotation requirements               │
│    ✓ Verify user has required role (SHIPPER or ADMIN)          │
│    ✓ If fails → return 403 Forbidden                           │
│    ✓ If passes → forward to controller                         │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│    4. CONTROLLER LAYER (BookingController)                      │
│    @PostMapping("/addBooking")                                  │
│    ✓ Deserialize JSON to BookingDTO                            │
│    ✓ Call service.createBooking(bookingDTO)                    │
│    ✓ Store reference to service response                       │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│    5. SERVICE LAYER (BookingServiceImpl)                         │
│    createBooking(BookingDTO b)                                   │
│    ✓ Extract userId from SecurityContext (JWT)                 │
│    ✓ Validate request:                                          │
│      - b != null                                                │
│      - shipper ID provided & exists                             │
│      - origin & destination sites different & valid             │
│      - weight, volume, commodity provided                       │
│      - pickup/delivery windows valid                            │
│    ✓ If validation fails → throw BadRequestException           │
│    ✓ On validation success:                                     │
│      - Map BookingDTO to Booking entity                         │
│      - Set createdByUserId from JWT                             │
│      - Call repository.save(booking)                            │
│      - Trigger @Aspect for audit logging                        │
│      - Call notification client (async notify shipper)          │
│      - Call task client (create task if needed)                 │
│    ✓ Return saved BookingDTO                                    │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│ 6. REPOSITORY LAYER (BookingRepository / JPA)                  │
│    ✓ Convert entity to SQL INSERT/UPDATE                       │
│    ✓ Execute against MySQL database                             │
│    ✓ Return persisted entity with generated ID                 │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│ 7. DATABASE LAYER (MySQL)                                       │
│    ✓ Execute INSERT statement into booking table               │
│    ✓ Return auto-generated bookingID                            │
│    ✓ Confirm transaction committed                              │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│ 8. ASPECT LAYER (ServiceAuditAspect) - @AfterReturning         │
│    ✓ Intercept successful createBooking() call                 │
│    ✓ Extract:                                                   │
│      - Action: "CREATE"                                         │
│      - ResourceType: "BOOKING"                                  │
│      - ResourceId: booking.bookingID                            │
│      - UserId: from request attribute or SecurityContext       │
│      - UserName: from request attribute or SecurityContext     │
│    ✓ Call AuditLogClient.log(...)                              │
│    ✓ Async post to AuditService at:                            │
│      http://AUDIT-SERVICE/cargoRoute/auditLog                  │
│    ✓ Return to controller                                       │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│ 9. INTER-SERVICE CLIENTS (Optional)                             │
│    ✓ NotificationClient sends booking notification             │
│    ✓ TaskClient creates follow-up task                         │
│    ✓ RoleResolverClient validates role permissions             │
│    All use @LoadBalanced RestTemplate → Eureka lookup          │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│ 10. CONTROLLER RESPONSE                                         │
│     HTTP/1.1 201 Created                                        │
│     Content-Type: application/json                              │
│     {                                                            │
│       "message": "Booking created successfully."               │
│     }                                                            │
└────────────────────┬────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│                   CLIENT RECEIVES RESPONSE                      │
│                 Booking successfully created                    │
└─────────────────────────────────────────────────────────────────┘
```

---

## API Endpoints

### BookingController
**Base Path**: `/cargoRoute/booking`

#### 1. Create Booking
```
POST /cargoRoute/booking/addBooking
Authorization: Bearer <JWT>
Content-Type: application/json

Request:
{
  "shipper": {
    "shipperID": 1
  },
  "originSiteID": 10,
  "destinationSiteID": 20,
  "pickupWindowStart": "2026-05-10T09:00:00",
  "pickupWindowEnd": "2026-05-10T12:00:00",
  "deliveryWindowStart": "2026-05-11T14:00:00",
  "deliveryWindowEnd": "2026-05-11T18:00:00",
  "weightKg": 100.5,
  "volumeM3": 25.0,
  "pieces": 50,
  "commodity": "Electronics",
  "specialHandlingFlags": "FRAGILE,HAZMAT"
}

Response: 201 Created
{ "message": "Booking created successfully." }

Authorization: @PreAuthorize("hasAnyRole('SHIPPER','ADMIN')")
```

#### 2. Get All Bookings
```
GET /cargoRoute/booking/getBookings
Authorization: Bearer <JWT>

Response: 200 OK
[
  {
    "bookingID": 1,
    "shipper": { "shipperID": 1, "shipperName": "ABC Corp" },
    "originSiteID": 10,
    "destinationSiteID": 20,
    "status": "NEW",
    ...
  },
  ...
]

Authorization: permitAll()
```

#### 3. Get Booking by ID
```
GET /cargoRoute/booking/getBookingById/{id}
Authorization: Bearer <JWT>

Response: 200 OK
{
  "bookingID": 1,
  "shipper": {...},
  "status": "CONFIRMED",
  ...
}

Authorization: permitAll()
Note: Used by other services (e.g., ExceptionService) via service-to-service calls
```

#### 4. Update Booking Status
```
PATCH /cargoRoute/booking/updateBookingStatus/{id}
Authorization: Bearer <JWT>
Content-Type: application/json

Request:
{
  "status": "CONFIRMED"  // or "IN_TRANSIT", "DELIVERED", "CANCELLED"
}

Response: 200 OK
{ "message": "Booking status updated successfully." }

Authorization: @PreAuthorize("hasAnyRole('DISPATCHER','DRIVER')")
```

#### 5. Get Bookings by Status
```
GET /cargoRoute/booking/getBookingsByStatus/{status}
Authorization: Bearer <JWT>

Example: /getBookingsByStatus/NEW

Response: 200 OK
[
  { "bookingID": 1, "status": "NEW", ... },
  { "bookingID": 3, "status": "NEW", ... }
]

Authorization: permitAll()
```

#### 6. Get Bookings by Shipper ID
```
GET /cargoRoute/booking/getBookingsByShipperID/{shipperId}
Authorization: Bearer <JWT>

Example: /getBookingsByShipperID/1

Response: 200 OK
[
  { "bookingID": 1, "shipper": { "shipperID": 1 }, ... },
  { "bookingID": 2, "shipper": { "shipperID": 1 }, ... }
]

Authorization: permitAll()
```

### ShipperController
**Base Path**: `/cargoRoute/shipper`

#### 1. Create Shipper
```
POST /cargoRoute/shipper/addShipper
Authorization: Bearer <JWT>

Request:
{
  "shipperName": "ABC Logistics",
  "contactPerson": "John Doe",
  "email": "john@abc.com",
  "phone": "1234567890"
}

Response: 201 Created
{ "message": "Shipper created successfully." }

Authorization: @PreAuthorize("hasRole('ADMIN')")
```

#### 2. Get All Shippers
```
GET /cargoRoute/shipper/getShippers
Authorization: Bearer <JWT>

Response: 200 OK
[
  {
    "shipperID": 1,
    "shipperName": "ABC Logistics",
    "contactPerson": "John Doe",
    ...
  },
  ...
]

Authorization: permitAll()
```

#### 3. Get Shipper by ID
```
GET /cargoRoute/shipper/getShipper/{id}
Authorization: Bearer <JWT>

Response: 200 OK
{
  "shipperID": 1,
  "shipperName": "ABC Logistics",
  ...
}

Authorization: permitAll()
```

#### 4. Update Shipper
```
PUT /cargoRoute/shipper/updateShipper/{id}
Authorization: Bearer <JWT>

Request:
{
  "shipperName": "ABC Logistics Updated",
  "contactPerson": "Jane Doe",
  ...
}

Response: 200 OK
{ "message": "Shipper updated successfully." }

Authorization: @PreAuthorize("hasRole('ADMIN')")
```

---

## Data Models

### Booking Entity
**File**: `entity/Booking.java`

```sql
CREATE TABLE booking (
    booking_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    shipper_id BIGINT NOT NULL FOREIGN KEY REFERENCES shipper(shipper_id),
    origin_site_id BIGINT NOT NULL,
    destination_site_id BIGINT NOT NULL,
    pickup_window_start DATETIME,
    pickup_window_end DATETIME,
    delivery_window_start DATETIME,
    delivery_window_end DATETIME,
    weight_kg DOUBLE,
    volume_m3 DOUBLE,
    pieces INTEGER,
    commodity VARCHAR(255),
    special_handling_flags VARCHAR(500),  -- CSV format: "FRAGILE,HAZMAT,COLD"
    status ENUM('NEW','CONFIRMED','IN_TRANSIT','DELIVERED','CANCELLED'),
    created_by_user_id BIGINT,  -- For audit & visibility control
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

**Key Fields**:
| Field | Type | Constraints | Purpose |
|-------|------|-----------|---------|
| `bookingID` | BIGINT | PK, Auto-increment | Unique identifier |
| `shipperID` | BIGINT | FK, NOT NULL | Associated shipper |
| `originSiteID` | BIGINT | NOT NULL | Pickup location ID |
| `destinationSiteID` | BIGINT | NOT NULL, ≠ originSiteID | Delivery location ID |
| `pickupWindowStart` | DATETIME | NOT NULL | Earliest pickup time |
| `pickupWindowEnd` | DATETIME | NOT NULL | Latest pickup time |
| `deliveryWindowStart` | DATETIME | NOT NULL | Earliest delivery time |
| `deliveryWindowEnd` | DATETIME | NOT NULL | Latest delivery time |
| `weightKg` | DOUBLE | NOT NULL | Total weight in kg |
| `volumeM3` | DOUBLE | NOT NULL | Total volume in m³ |
| `pieces` | INTEGER | NOT NULL | Number of pieces |
| `commodity` | VARCHAR | NOT NULL | Description of goods |
| `specialHandlingFlags` | VARCHAR | | CSV: FRAGILE, HAZMAT, COLD, etc. |
| `status` | ENUM | DEFAULT 'NEW' | NEW, CONFIRMED, IN_TRANSIT, DELIVERED, CANCELLED |
| `createdByUserId` | BIGINT | | User who created booking (audit) |

### Shipper Entity
**File**: `entity/Shipper.java`

```sql
CREATE TABLE shipper (
    shipper_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    shipper_name VARCHAR(255) NOT NULL UNIQUE,
    contact_person VARCHAR(255),
    email VARCHAR(100) UNIQUE,
    phone VARCHAR(20),
    address TEXT,
    status ENUM('ACTIVE','INACTIVE','SUSPENDED'),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

**Relationships**:
- One Shipper → Many Bookings (One-to-Many)
- Shipper.bookings = List<Booking> with @OneToMany

---

## Cross-Service Communication

### Service Discovery (Eureka)

**Configuration** (in `application.yml`):
```yaml
eureka:
  instance:
    preferIpAddress: true
  client:
    serviceUrl:
      defaultZone: http://localhost:8761/eureka
    registryFetchIntervalSeconds: 5
```

**Registration**:
- Service registers itself with Eureka server on startup
- Service name: `BOOKING-SERVICE` (from `spring.application.name`)
- Health checks sent every 30 seconds (default)
- Deregisters on graceful shutdown

### Inter-Service Clients

#### 1. **AuditLogClient**
**File**: `clients/AuditLogClient.java`

```java
@FeignClient(name = "AUDIT-SERVICE")  // Looks up AUDIT-SERVICE in Eureka
public interface AuditLogClient {
    @PostMapping("/cargoRoute/auditLog")
    void log(
        @RequestParam Long userId,
        @RequestParam String action,
        @RequestParam String resourceType,
        @RequestParam Long resourceId,
        @RequestParam String details
    );
}
```

**When Called**:
- After successful CREATE/UPDATE/DELETE operations (via @Aspect)
- Logs who did what, when, to which resource

#### 2. **NotificationClient**
**File**: `clients/NotificationClient.java`

```java
@FeignClient(name = "NOTIFICATION-SERVICE")
public interface NotificationClient {
    @PostMapping("/cargoRoute/notify")
    void sendNotification(@RequestBody NotificationDTO dto);
}
```

**When Called**:
- After booking creation
- Notifies shipper, dispatcher, or assigned fleet manager
- Async (doesn't block booking creation)

#### 3. **TaskClient**
**File**: `clients/TaskClient.java`

```java
@FeignClient(name = "TASK-SERVICE")
public interface TaskClient {
    @PostMapping("/cargoRoute/task")
    void createTask(@RequestBody TaskDTO dto);
}
```

**When Called**:
- After booking confirmation
- Creates dispatch/delivery tasks for fleet

#### 4. **RoleResolverClient**
**File**: `clients/RoleResolverClient.java`

```java
@FeignClient(name = "AUTH-SERVICE")
public interface RoleResolverClient {
    @GetMapping("/cargoRoute/auth/role/{userId}")
    String resolveUserRole(@PathVariable Long userId);
}
```

**When Called**:
- To verify user's role when creating bookings
- Fallback role resolution if JWT doesn't contain role

### Load Balancing

The `RestTemplate` is configured with `@LoadBalanced`:
```java
@Bean
@LoadBalanced
public RestTemplate getRestTemplate() {
    return new RestTemplate();
}
```

**Effect**:
- All RestTemplate calls to service names (e.g., "AUDIT-SERVICE") are routed through Eureka client-side load balancer
- If multiple instances exist, requests are distributed (round-robin)
- Failed instances are automatically removed from load balancer pool

---

## Audit & Logging

### ServiceAuditAspect
**File**: `audit/ServiceAuditAspect.java`

**Purpose**: Automatically log all mutating operations (CREATE, UPDATE, DELETE) without modifying service code.

**How It Works**:

```
Method Call (e.g., service.createBooking())
        │
        ▼
@AfterReturning Aspect Intercepts
        │
        ├─ Check if method name matches patterns:
        │  - create*()
        │  - update*()
        │  - delete*()
        │
        ├─ Extract operation details:
        │  - Action: "CREATE" | "UPDATE" | "DELETE"
        │  - ResourceType: Class name (e.g., "BOOKING")
        │  - ResourceId: Extracted from return object
        │  - UserId: From request attribute (JWT) or SecurityContext
        │  - UserName: From request attribute (JWT) or SecurityContext
        │
        ├─ Build audit details string with all relevant info
        │
        └─ Call AuditLogClient.log() to post to AUDIT-SERVICE
```

**Audit Information Captured**:
```
- userId: Who performed the action (from JWT token)
- action: CREATE | UPDATE | DELETE
- resourceType: BOOKING | SHIPPER | etc.
- resourceId: The ID of the resource affected
- timestamp: Server timestamp (implicit)
- details: Rich context about the operation
  (includes user name, resource details, before/after state)
```

**Example Audit Log Entry**:
```json
{
  "auditId": 42,
  "userId": 5,
  "userName": "shipper@abc.com",
  "action": "CREATE",
  "resourceType": "BOOKING",
  "resourceId": 1001,
  "timestamp": "2026-05-08T14:30:45Z",
  "details": "User shipper@abc.com created Booking#1001 from site 10 to site 20"
}
```

---

## Database Configuration

### Connection Settings
**File**: `application.yml`

```yaml
spring:
  datasource:
    url: jdbc:mysql://localhost:3306/cargoroute
    username: root
    password: 1234
  jpa:
    show-sql: true                          # Log SQL queries to console (dev only)
    hibernate:
      ddl-auto: update                      # Auto-update schema
    database-platform: org.hibernate.dialect.MySQLDialect
```

### Schema Management

**DDL Strategy**: `ddl-auto: update`
- ✅ Creates tables on first run (if they don't exist)
- ✅ Adds new columns if entity fields added
- ✅ **WARNING**: Does NOT drop columns when entity fields removed
- **Recommendation**: Use `validate` in production to prevent accidental schema changes

### Database Design Principles

1. **Entity Relationships**:
   - Booking → Shipper (Many-to-One via FK)
   - Uses `@JoinColumn` with explicit FK column name

2. **Audit Fields** (Optional but Recommended):
   - `createdByUserId`: Set automatically from JWT
   - `createdAt`: Auto-set by `@CreationTimestamp`
   - `updatedAt`: Auto-set by Hibernate UpdateTimestamp

3. **Status Enums**:
   - Stored as VARCHAR in DB with @Enumerated(EnumType.STRING)
   - Allows easy reading in database tools
   - Protects against ordinal-based enum changes

---

## Service Registry Integration

### Eureka Client Registration

**Registration Process**:
1. Service starts up
2. `@EnableDiscoveryClient` triggers Eureka registration
3. Service instance metadata (name, IP, port) sent to Eureka server
4. Service appears in Eureka UI at `http://localhost:8761`

**Service Status Indicators**:
- 🟢 **UP**: Service is healthy and accepting requests
- 🟡 **STARTING**: Service is initializing
- 🔴 **DOWN**: Service is unavailable
- ⚪ **OUT_OF_SERVICE**: Service is online but not accepting traffic

### Service-to-Service Discovery

When calling another service:
```java
// Using service name (not IP:port)
@FeignClient(name = "AUDIT-SERVICE")
public interface AuditLogClient {
    @PostMapping("/cargoRoute/auditLog")
    void log(...);
}
```

**Resolution Flow**:
1. Feign client intercepts call to "AUDIT-SERVICE"
2. Queries Eureka for instances of "AUDIT-SERVICE"
3. Selects instance using load balancer (round-robin)
4. Routes HTTP request to selected instance
5. If instance fails, automatically tries next instance

### Health Checks

Default health check interval: **30 seconds**
- Eureka server expects heartbeat every 30 seconds
- If no heartbeat for 3+ intervals (90 seconds), instance marked as DOWN
- Server continues to accept traffic but excluded from new requests

---

## Error Handling

### Exception Types

```java
// In exception/ package

BadRequestException
  ↳ Thrown when request validation fails
  ↳ HTTP Status: 400 Bad Request
  ↳ Examples: Missing required field, invalid date range

ResourceNotFoundException
  ↳ Thrown when requested resource doesn't exist
  ↳ HTTP Status: 404 Not Found
  ↳ Examples: Booking ID not found, Shipper doesn't exist

UnauthorizedException
  ↳ Thrown when JWT is missing or invalid
  ↳ HTTP Status: 401 Unauthorized
  ↳ Examples: Expired token, invalid signature

ForbiddenException
  ↳ Thrown when user lacks required role
  ↳ HTTP Status: 403 Forbidden
  ↳ Examples: Dispatcher trying to create booking (requires SHIPPER/ADMIN)
```

### Global Exception Handler (if implemented)
Would typically map exceptions to HTTP responses:
```java
@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(BadRequestException.class)
    public ResponseEntity<ErrorResponse> handleBadRequest(BadRequestException ex) {
        return ResponseEntity.badRequest().body(new ErrorResponse(ex.getMessage()));
    }
}
```

---

## Startup Checklist

When deploying BookingService, verify:

✅ **Database**
- [ ] MySQL server running on localhost:3306
- [ ] Database `cargoroute` exists
- [ ] User `root` with password `1234` has access
- [ ] Tables will be auto-created by Hibernate

✅ **Eureka**
- [ ] Eureka server running on localhost:8761
- [ ] Service registers successfully (visible in Eureka UI)

✅ **Dependencies**
- [ ] Spring Boot 4.0.5
- [ ] Java 17 installed
- [ ] Maven build succeeds

✅ **Configuration**
- [ ] `application.yml` is in classpath
- [ ] JWT secret key is secure (currently hardcoded - TODO: externalize)
- [ ] Port 7070 is not in use

✅ **Security**
- [ ] JWT tokens from Auth Service are generated correctly
- [ ] Token includes `userId` claim for audit tracking
- [ ] Token includes `role` claim for authorization

✅ **Inter-Service Communication**
- [ ] Other services (Audit, Notification, Task) are available or gracefully handle timeouts
- [ ] RestTemplate is configured with @LoadBalanced

✅ **Logging**
- [ ] Audit logs are being posted to AUDIT-SERVICE
- [ ] SQL logs are appearing (if show-sql: true)

---

## Performance Considerations

### Database Optimization
- Add indexes on frequently queried columns: `shipperID`, `status`, `createdByUserId`
- Consider pagination for large result sets (not implemented yet)

### Caching
- Consider caching Shipper data (slow-changing)
- Use Spring Cache abstraction (`@Cacheable`)

### Async Operations
- Notification and Task creation should be async (currently blocking)
- Use `@Async` or message queues (RabbitMQ/Kafka)

### Connection Pooling
- Configure HikariCP connection pool (default: 10 connections)
- Monitor under high load

---

## Troubleshooting

### Common Issues

**Issue**: 401 Unauthorized on booking endpoints
- **Cause**: Missing or invalid JWT token
- **Fix**: Include valid JWT in Authorization header: `Authorization: Bearer <token>`

**Issue**: 403 Forbidden when creating booking
- **Cause**: User role is not SHIPPER or ADMIN
- **Fix**: Ensure JWT token includes correct role claim

**Issue**: Service doesn't appear in Eureka
- **Cause**: Eureka server unreachable or wrong URL
- **Fix**: Check `eureka.client.serviceUrl.defaultZone` in `application.yml`

**Issue**: Database connection timeout
- **Cause**: MySQL not running or wrong credentials
- **Fix**: Verify MySQL connection string and credentials in `application.yml`

**Issue**: Audit logs not being recorded
- **Cause**: AUDIT-SERVICE unavailable or AuditLogClient failing silently
- **Fix**: Check logs for exceptions, verify AUDIT-SERVICE is running

---

## Future Enhancements

1. **JWT Token Refresh**: Implement refresh token mechanism
2. **Pagination**: Add pagination to list endpoints
3. **Async Processing**: Use message queue for notifications and tasks
4. **Caching**: Implement Redis caching for frequently accessed data
5. **API Documentation**: Add Swagger/OpenAPI annotations
6. **Rate Limiting**: Implement rate limiting per user/API key
7. **Transactional Consistency**: Review transaction boundaries
8. **Monitoring**: Add Micrometer metrics and Prometheus integration

---

*Document Version: 1.0*  
*Last Updated: May 8, 2026*
