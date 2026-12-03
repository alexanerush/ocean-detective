# Ocean Detective — Database Schema

## 1. Database Architecture

Ocean Detective uses a relational PostgreSQL database
for persistent storage of structured application data.

The database separates user accounts, satellite image
metadata, machine learning models, analysis executions,
semantic classes and detection statistics.

Database management system: PostgreSQL 17.5.
Application ORM: Sequelize.
Backend: Node.js, Express and TypeScript.

## 2. Logical Schema

The database contains six domain entities:

| Entity | Purpose | Primary key |
|---|---|---|
| users | User accounts | user_id |
| satellite_images | Uploaded image metadata | image_id |
| ml_models | Machine learning model catalog | model_id |
| analyses | Analysis execution records | analysis_id |
| object_classes | Semantic class catalog | class_id |
| detections | Per-class detection statistics | detection_id |

An additional technical table, schema_migrations,
tracks applied database migrations.

## 3. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ SATELLITE_IMAGES : owns
    SATELLITE_IMAGES ||--o{ ANALYSES : receives
    ML_MODELS ||--o{ ANALYSES : processes
    ANALYSES ||--o{ DETECTIONS : produces
    OBJECT_CLASSES ||--o{ DETECTIONS : categorizes

    USERS {
        bigint user_id PK
        varchar email UK
        text password_hash
        timestamptz created_at
    }

    SATELLITE_IMAGES {
        bigint image_id PK
        bigint user_id FK
        text original_filename
        text storage_uri
        char sha256
        bigint file_size_bytes
        integer width_pixels
        integer height_pixels
        smallint band_count
        timestamptz uploaded_at
    }

    ML_MODELS {
        bigint model_id PK
        varchar model_name
        varchar version
        text artifact_uri
        timestamptz created_at
    }

    ANALYSES {
        bigint analysis_id PK
        bigint image_id FK
        bigint model_id FK
        varchar status
        timestamptz submitted_at
        timestamptz completed_at
        text mask_storage_uri
        text error_message
    }

    OBJECT_CLASSES {
        bigint class_id PK
        integer class_code UK
        varchar class_name UK
        text description
    }

    DETECTIONS {
        bigint detection_id PK
        bigint analysis_id FK
        bigint class_id FK
        integer pixel_count
        numeric mean_confidence
    }
```

The diagram represents the six domain tables.
Exact column lengths, nullability, defaults and composite
unique constraints are documented in the Data Dictionary.

## 4. Relationships and Cardinality

| Parent entity | Child entity | Cardinality | Foreign key | Delete behavior |
|---|---|---|---|---|
| users | satellite_images | 1:N | user_id | RESTRICT |
| satellite_images | analyses | 1:N | image_id | RESTRICT |
| ml_models | analyses | 1:N | model_id | RESTRICT |
| analyses | detections | 1:N | analysis_id | CASCADE |
| object_classes | detections | 1:N | class_id | RESTRICT |

Each satellite image belongs to exactly one user.

Each analysis references exactly one satellite image
and one machine learning model.

Each detection references exactly one analysis
and one semantic class.

A parent entity may have zero or multiple child records.

The detections table resolves the relationship between
analyses and semantic classes while storing aggregated
classification statistics.

## 5. Candidate Keys

| Table | Candidate keys |
|---|---|
| users | user_id; email |
| satellite_images | image_id |
| ml_models | model_id; (model_name, version) |
| analyses | analysis_id |
| object_classes | class_id; class_code; class_name |
| detections | detection_id; (analysis_id, class_id) |

Composite unique constraints prevent duplicate model
versions and duplicate class statistics within an analysis.

## 6. Database Normalization

The domain schema is designed according to the principles
of Third Normal Form (3NF).

### First Normal Form (1NF)

- Each table has a primary key.
- Columns contain atomic values within the relational model.
- Repeating groups are represented by separate records.
- Detection statistics are stored as individual class records
  rather than repeated columns inside the analyses table.

### Second Normal Form (2NF)

- Non-key attributes depend on the complete candidate key.
- Model metadata depends on the model identifier or the
  combination of model name and version.
- Detection statistics depend on the complete combination
  of analysis and semantic class.

### Third Normal Form (3NF)

- User account information is separated from image metadata.
- Model names and versions are stored in ml_models rather
  than duplicated across analysis records.
- Semantic class names and descriptions are stored in
  object_classes rather than duplicated in detections.
- Analysis execution metadata is separated from per-class
  classification statistics.
- Relationships are represented using foreign keys.

Under the intended domain functional dependencies,
this structure satisfies the design principles of 3NF.

The analysis history view combines related data for
convenient reading without duplicating it in domain tables.

## 7. Referential Integrity

Foreign key constraints maintain consistency between
related entities.

RESTRICT prevents deletion of parent records while
dependent records exist.

CASCADE removes detection records when their associated
analysis is deleted.

Additional UNIQUE, CHECK and NOT NULL constraints
enforce domain-specific integrity rules.

## 8. Physical Storage Strategy

PostgreSQL stores structured data and artifact references.

Large binary files are stored separately in the file system:

- Uploaded GeoTIFF satellite images.
- Trained machine learning models.
- Generated segmentation masks.
- Confidence maps and visualization artifacts.

SHA-256 checksums are stored for uploaded satellite images.

This separation avoids storing large raster and model
artifacts directly inside relational tables.

## 9. Analysis Data Lifecycle

```mermaid
flowchart TD
    A[Registered user] --> B[Upload satellite image]
    B --> C[Store image metadata]
    C --> D[Create analysis record]
    M[ML model catalog] --> D
    D --> E[Python ML inference]
    E --> F{Inference successful?}
    F -->|Yes| G[Store detection statistics]
    G --> H[Mark analysis COMPLETED]
    F -->|No| I[Mark analysis FAILED]
    H --> J[Display analysis results]
    H --> K[Analysis history]
    I --> K
```

The backend coordinates database operations and
machine learning inference.

Completed analysis records are protected against
modification by a database trigger.

## 10. Database Implementation

The authoritative database schema is defined by
version-controlled SQL migrations.

| Migration | Purpose |
|---|---|
| 001_schema.sql | Domain tables and core constraints |
| 002_features.sql | Additional database features |
| 003_permissions.sql | Database roles and privileges |
| 004_rf_catalog.sql | Initial model and semantic class catalog |

Sequelize provides ORM mappings between TypeScript
application code and PostgreSQL tables.

## 11. Verification

Database metadata inspection confirmed:

- PostgreSQL version 17.5.
- Six domain tables and one migration tracking table.
- Five foreign key relationships.
- Nineteen indexes, including constraint-backed indexes.
- Thirty explicit constraints in the public schema.
- One database view.
- One application-defined trigger.
- Two application-defined database functions.
- One registered machine learning model.
- Fifteen registered semantic classes.

These results describe the inspected local database.
They do not constitute a complete behavioral or
performance audit.

## 12. Related Documentation

- [Data Dictionary](DATA-DICTIONARY.md)
- [SQL migrations](../../backend/migrations/)
- [Sequelize models](../../backend/src/db/models.ts)
- [Backend documentation](../../backend/README.md)
- [Project README](../../README.md)
