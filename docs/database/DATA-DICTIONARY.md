# Ocean Detective — Data Dictionary

## 1. Overview

Ocean Detective uses PostgreSQL as its relational database
management system.

The database stores user accounts, satellite image metadata,
machine learning model metadata, analysis records, semantic
object classes and per-class detection statistics.

The schema contains six domain tables and one technical
migration tracking table.

The domain schema was verified against a running
PostgreSQL 17.5 database.

## 2. Notation

- PK: Primary Key.
- FK: Foreign Key.
- UQ: Unique constraint.
- NN: NOT NULL.
- IDENTITY: Automatically generated identifier.
- TIMESTAMPTZ: Timestamp with time zone.
- NULL: Optional attribute.

## 3. Table: users

Stores registered user accounts and authentication information.

| Column | Data type | Constraints | Description |
|---|---|---|---|
| user_id | BIGINT | PK, IDENTITY | Unique user identifier |
| email | VARCHAR(254) | NN, UQ | User email address |
| password_hash | TEXT | NN | Argon2 password hash |
| created_at | TIMESTAMPTZ | NN, DEFAULT NOW() | Account creation timestamp |

Additional constraints:

- Email length after trimming must exceed three characters.
- Email addresses must be unique.
- Plaintext passwords are not stored.

## 4. Table: satellite_images

Stores metadata and storage references for uploaded
satellite images.

| Column | Data type | Constraints | Description |
|---|---|---|---|
| image_id | BIGINT | PK, IDENTITY | Unique image identifier |
| user_id | BIGINT | FK, NN | Owner identifier referencing users |
| original_filename | TEXT | NN | Original uploaded filename |
| storage_uri | TEXT | NN | Private file storage reference |
| sha256 | CHAR(64) | NN | SHA-256 file checksum |
| file_size_bytes | BIGINT | NN | Uploaded file size in bytes |
| width_pixels | INTEGER | NN | Raster width in pixels |
| height_pixels | INTEGER | NN | Raster height in pixels |
| band_count | SMALLINT | NN | Number of spectral bands |
| uploaded_at | TIMESTAMPTZ | NN, DEFAULT NOW() | Upload timestamp |

Additional constraints:

- File size must be between 1 and 26214400 bytes (25 MiB).
- Width and height must be between 1 and 1024 pixels.
- Band count must be between 1 and 11.
- Filename and storage reference must not be empty.
- SHA-256 checksum must contain 64 hexadecimal characters.
- Deletion of a referenced user is restricted.

The database permits images with up to 11 bands.
Multispectral inference requires exactly 11 compatible bands.

## 5. Table: ml_models

Stores metadata describing available machine learning models.

| Column | Data type | Constraints | Description |
|---|---|---|---|
| model_id | BIGINT | PK, IDENTITY | Unique model identifier |
| model_name | VARCHAR(100) | NN | Machine learning model name |
| version | VARCHAR(50) | NN | Model version |
| artifact_uri | TEXT | NN | Trained model artifact reference |
| created_at | TIMESTAMPTZ | NN, DEFAULT NOW() | Catalog entry creation timestamp |

Additional constraints:

- The combination of model_name and version must be unique.

The initial catalog contains Multispectral Random Forest,
version 1.0.

## 6. Table: analyses

Stores analysis execution metadata and processing status.

| Column | Data type | Constraints | Description |
|---|---|---|---|
| analysis_id | BIGINT | PK, IDENTITY | Unique analysis identifier |
| image_id | BIGINT | FK, NN | Reference to satellite_images |
| model_id | BIGINT | FK, NN | Reference to ml_models |
| status | VARCHAR(20) | NN, DEFAULT PENDING | Current processing status |
| submitted_at | TIMESTAMPTZ | NN, DEFAULT NOW() | Analysis submission timestamp |
| completed_at | TIMESTAMPTZ | NULL | Analysis completion timestamp |
| mask_storage_uri | TEXT | NULL | Generated segmentation mask reference |
| error_message | TEXT | NULL | Processing failure information |

Allowed status values:

- PENDING
- RUNNING
- COMPLETED
- FAILED

Additional constraints:

- COMPLETED analyses require a completion timestamp and
  mask storage reference, with no error message.
- FAILED analyses require a completion timestamp and
  must not have a mask storage reference.
- PENDING and RUNNING analyses must not have a completion
  timestamp, mask storage reference or error message.
- Completion time must not precede submission time.
- Deletion of referenced images and models is restricted.
- A database trigger prevents changes to completed analysis
  records, except no-op updates.

## 7. Table: object_classes

Stores the semantic classification catalog used by
the machine learning model.

| Column | Data type | Constraints | Description |
|---|---|---|---|
| class_id | BIGINT | PK, IDENTITY | Internal class identifier |
| class_code | INTEGER | NN, UQ | Semantic classification code |
| class_name | VARCHAR(100) | NN, UQ | Human-readable class name |
| description | TEXT | NULL | Optional class description |

The initial catalog contains 15 semantic classes.

| Class code | Class name |
|---|---|
| 1 | Marine Debris |
| 2 | Dense Sargassum |
| 3 | Sparse Sargassum |
| 4 | Natural Organic Material |
| 5 | Ship |
| 6 | Clouds |
| 7 | Marine Water |
| 8 | Sediment-Laden Water |
| 9 | Foam |
| 10 | Turbid Water |
| 11 | Shallow Water |
| 12 | Waves |
| 13 | Cloud Shadows |
| 14 | Wakes |
| 15 | Mixed Water |

## 8. Table: detections

Stores aggregated classification statistics for each
semantic class within an analysis.

| Column | Data type | Constraints | Description |
|---|---|---|---|
| detection_id | BIGINT | PK, IDENTITY | Unique detection record identifier |
| analysis_id | BIGINT | FK, NN | Reference to analyses |
| class_id | BIGINT | FK, NN | Reference to object_classes |
| pixel_count | INTEGER | NN | Number of pixels assigned to the class |
| mean_confidence | NUMERIC(5,4) | NULL | Mean model confidence for the class |

Additional constraints:

- Pixel count must be non-negative.
- Mean confidence must be between 0 and 1 when present.
- The combination of analysis_id and class_id must be unique.
- Deleting an analysis cascades to its detection records.
- Deletion of referenced semantic classes is restricted.

Detection statistics represent classified pixels rather
than counts of individual physical debris objects.

Model confidence is derived from Random Forest prediction
probabilities and is not calibrated.

## 9. Database View: v_analysis_history

Provides a joined representation of analysis metadata,
uploaded filenames and machine learning model information.

| Column | Data type | Source |
|---|---|---|
| analysis_id | BIGINT | analyses |
| image_id | BIGINT | analyses |
| original_filename | TEXT | satellite_images |
| status | VARCHAR(20) | analyses |
| submitted_at | TIMESTAMPTZ | analyses |
| completed_at | TIMESTAMPTZ | analyses |
| model_name | VARCHAR(100) | ml_models |
| version | VARCHAR(50) | ml_models |

The view joins analyses, satellite_images and ml_models.

Application-level ownership checks remain necessary when
returning analysis history to authenticated users.

## 10. Technical Table: schema_migrations

Tracks database migrations applied by the migration runner.

The table is separate from the six domain tables.

The migration name is its primary key.

The complete technical table definition is maintained
by the migration runner.

## 11. Data Storage Strategy

PostgreSQL stores structured relational data and file
references rather than large binary satellite images,
trained model artifacts or generated segmentation files.

Binary artifacts are maintained in the file system.

User-uploaded images and generated analysis artifacts
are stored in private application storage.

## 12. Sources of Truth

- [Core schema](../../backend/migrations/001_schema.sql)
- [Advanced database features](../../backend/migrations/002_features.sql)
- [Database permissions](../../backend/migrations/003_permissions.sql)
- [Initial model and class catalog](../../backend/migrations/004_rf_catalog.sql)
- [Sequelize models](../../backend/src/db/models.ts)

The SQL migrations define the authoritative database schema.
Sequelize models provide application-level ORM mappings.
