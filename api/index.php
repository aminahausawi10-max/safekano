<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$uploadsDir = is_writable(__DIR__) ? (__DIR__ . '/uploads') : (sys_get_temp_dir() . '/uploads');
if (!is_dir($uploadsDir)) {
    @mkdir($uploadsDir, 0755, true);
}

/**
 * Load environment variables from .env.local or .env if present.
 */
function loadEnvFile(string $path): void
{
    if (!file_exists($path)) {
        return;
    }
    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $pos = strpos($trimmed, '=');
        if ($pos === false) {
            continue;
        }
        $key = trim(substr($trimmed, 0, $pos));
        $val = trim(substr($trimmed, $pos + 1));
        if ((str_starts_with($val, '"') && str_ends_with($val, '"')) || (str_starts_with($val, "'") && str_ends_with($val, "'"))) {
            $val = substr($val, 1, -1);
        }
        if ($key !== '' && getenv($key) === false) {
            putenv("{$key}={$val}");
            $_ENV[$key] = $val;
        }
    }
}

loadEnvFile(__DIR__ . '/.env.local');
loadEnvFile(__DIR__ . '/.env');

/**
 * Execute a parameterized SQL query against Neon's HTTP SQL endpoint.
 */
function neonQuery(string $sql, array $params = []): array
{
    $databaseUrl = getenv('DATABASE_URL') ?: ($_ENV['DATABASE_URL'] ?? ($_SERVER['DATABASE_URL'] ?? ''));
    if ($databaseUrl === '') {
        throw new RuntimeException('DATABASE_URL is not configured.');
    }

    $host = parse_url($databaseUrl, PHP_URL_HOST);
    if (!$host) {
        throw new RuntimeException('Invalid DATABASE_URL host.');
    }

    $endpoint = "https://{$host}/sql";
    $payload = json_encode([
        'query' => $sql,
        'params' => array_values($params),
    ], JSON_UNESCAPED_UNICODE);

    if ($payload === false) {
        throw new RuntimeException('Failed to encode SQL payload.');
    }

    $headers = [
        'Content-Type: application/json',
        'Neon-Connection-String: ' . $databaseUrl,
    ];

    if (function_exists('curl_init')) {
        $hasCaBundle = (string) ini_get('curl.cainfo') !== '' || (string) ini_get('openssl.cafile') !== '';
        $ch = curl_init($endpoint);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_SSL_VERIFYPEER => $hasCaBundle,
        ]);
        $response = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($response === false) {
            throw new RuntimeException('Neon HTTP request failed: ' . $curlErr);
        }
    } else {
        $context = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => implode("\r\n", $headers) . "\r\n",
                'content' => $payload,
                'timeout' => 15,
                'ignore_errors' => true,
            ],
        ]);
        $response = @file_get_contents($endpoint, false, $context);
        $httpCode = 200;
        if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) {
            $httpCode = (int) $m[1];
        }
        if ($response === false) {
            throw new RuntimeException('Neon HTTP request failed.');
        }
    }

    $decoded = json_decode($response, true);
    if (!is_array($decoded)) {
        throw new RuntimeException('Invalid JSON response from Neon.');
    }
    if ($httpCode >= 400) {
        $msg = $decoded['message'] ?? $decoded['error'] ?? ('HTTP ' . $httpCode);
        throw new RuntimeException('Neon SQL error: ' . $msg);
    }

    return $decoded;
}

/**
 * Ensure required tables exist in Neon Postgres.
 */
function ensureSchema(): void
{
    static $initialized = false;
    if ($initialized) {
        return;
    }

    neonQuery("
        CREATE TABLE IF NOT EXISTS members (
            id SERIAL PRIMARY KEY,
            membership_id VARCHAR(32) UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            dob VARCHAR(20) NOT NULL,
            phone VARCHAR(40) NOT NULL,
            address TEXT NOT NULL,
            occupation TEXT NOT NULL,
            photo_path TEXT NOT NULL,
            date_issued VARCHAR(32) NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ
        )
    ");

    neonQuery("
        CREATE TABLE IF NOT EXISTS messages (
            id SERIAL PRIMARY KEY,
            message_uid VARCHAR(64) UNIQUE NOT NULL,
            membership_id VARCHAR(32) NOT NULL,
            full_name TEXT NOT NULL,
            category TEXT NOT NULL,
            message TEXT NOT NULL,
            created_at_label VARCHAR(40) NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    ");

    $initialized = true;
}

/**
 * Send JSON response and exit.
 */
function respond(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Save a base64 data URL image to uploads/ and return relative path.
 */
function savePhotoDataUrl(string $dataUrl, string $membershipId, string $uploadsDir): ?string
{
    if (!preg_match('/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i', $dataUrl, $matches)) {
        return null;
    }
    $ext = strtolower($matches[1]) === 'jpeg' ? 'jpg' : strtolower($matches[1]);
    $binary = base64_decode($matches[2], true);
    if ($binary === false) {
        return null;
    }
    $safeId = preg_replace('/[^A-Za-z0-9\-]/', '', $membershipId);
    $filename = $safeId . '.' . $ext;
    $fullPath = $uploadsDir . '/' . $filename;
    if (file_put_contents($fullPath, $binary) === false) {
        return null;
    }
    return 'uploads/' . $filename;
}

/**
 * Generate a unique Membership ID in format MMRG-KN-YYYY-XXXX.
 */
function generateUniqueMembershipId(): string
{
    $year = date('Y');
    for ($i = 0; $i < 20; $i++) {
        $num = str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
        $candidate = "MMRG-KN-{$year}-{$num}";
        $res = neonQuery('SELECT 1 FROM members WHERE membership_id = $1 LIMIT 1', [$candidate]);
        if (empty($res['rows'])) {
            return $candidate;
        }
    }
    return "MMRG-KN-{$year}-" . substr((string) time(), -4);
}

try {
    ensureSchema();
} catch (Throwable $e) {
    respond(['success' => false, 'error' => $e->getMessage()], 500);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $action = $_GET['action'] ?? '';

    if ($action === 'get_member') {
        $id = trim((string) ($_GET['id'] ?? ''));
        if ($id === '') {
            respond(['success' => false, 'error' => 'Membership ID is required.'], 400);
        }
        $res = neonQuery(
            'SELECT membership_id AS "membershipId", full_name AS "fullName", dob, phone, address, occupation, photo_path AS "photoPath", date_issued AS "dateIssued", created_at AS "createdAt" FROM members WHERE membership_id = $1 LIMIT 1',
            [$id]
        );
        if (empty($res['rows'])) {
            respond(['success' => false, 'error' => 'Member not found.'], 404);
        }
        respond(['success' => true, 'member' => $res['rows'][0]]);
    }

    if ($action === 'get_messages') {
        $res = neonQuery(
            'SELECT message_uid AS id, membership_id AS "membershipId", full_name AS "fullName", category, message, created_at_label AS "createdAt" FROM messages ORDER BY id DESC'
        );
        $messages = $res['rows'] ?? [];
        respond(['success' => true, 'messages' => $messages, 'totalCount' => count($messages)]);
    }

    respond(['success' => true, 'status' => 'MMRG Supporters API (Neon Postgres) is running.']);
}

if ($method === 'POST') {
    $rawBody = file_get_contents('php://input');
    $input = json_decode($rawBody ?: '', true);
    if (!is_array($input)) {
        respond(['success' => false, 'error' => 'Invalid JSON request body.'], 400);
    }

    $action = $input['action'] ?? '';

    if ($action === 'register') {
        $fullName = trim((string) ($input['fullName'] ?? ''));
        $dob = trim((string) ($input['dob'] ?? ''));
        $phone = trim((string) ($input['phone'] ?? ''));
        $address = trim((string) ($input['address'] ?? ''));
        $occupation = trim((string) ($input['occupation'] ?? ''));
        $photo = trim((string) ($input['photo'] ?? ''));

        if ($fullName === '' || $dob === '' || $phone === '' || $address === '' || $occupation === '' || $photo === '') {
            respond(['success' => false, 'error' => 'All required fields including passport photo must be provided.'], 422);
        }

        $membershipId = generateUniqueMembershipId();
        $photoPath = $photo;
        if (str_starts_with($photo, 'data:image/')) {
            $savedPath = savePhotoDataUrl($photo, $membershipId, $uploadsDir);
            if ($savedPath !== null) {
                $photoPath = $savedPath;
            }
        }

        $dateIssued = date('d M Y');
        neonQuery(
            'INSERT INTO members (membership_id, full_name, dob, phone, address, occupation, photo_path, date_issued) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
            [$membershipId, $fullName, $dob, $phone, $address, $occupation, $photoPath, $dateIssued]
        );

        $member = [
            'membershipId' => $membershipId,
            'fullName' => $fullName,
            'dob' => $dob,
            'phone' => $phone,
            'address' => $address,
            'occupation' => $occupation,
            'photoPath' => $photoPath,
            'dateIssued' => $dateIssued,
        ];

        respond(['success' => true, 'member' => $member], 201);
    }

    if ($action === 'update_member') {
        $membershipId = trim((string) ($input['membershipId'] ?? ''));
        $fullName = trim((string) ($input['fullName'] ?? ''));
        $dob = trim((string) ($input['dob'] ?? ''));
        $phone = trim((string) ($input['phone'] ?? ''));
        $address = trim((string) ($input['address'] ?? ''));
        $occupation = trim((string) ($input['occupation'] ?? ''));
        $photo = trim((string) ($input['photo'] ?? ''));

        if ($membershipId === '' || $fullName === '' || $dob === '' || $phone === '' || $address === '' || $occupation === '') {
            respond(['success' => false, 'error' => 'All required fields must be provided.'], 422);
        }

        $existing = neonQuery(
            'SELECT photo_path AS "photoPath", date_issued AS "dateIssued" FROM members WHERE membership_id = $1 LIMIT 1',
            [$membershipId]
        );
        if (empty($existing['rows'])) {
            respond(['success' => false, 'error' => 'Member not found.'], 404);
        }

        $photoPath = $existing['rows'][0]['photoPath'];
        if ($photo !== '' && str_starts_with($photo, 'data:image/')) {
            $savedPath = savePhotoDataUrl($photo, $membershipId, $uploadsDir);
            if ($savedPath !== null) {
                $photoPath = $savedPath;
            }
        }

        neonQuery(
            'UPDATE members SET full_name = $1, dob = $2, phone = $3, address = $4, occupation = $5, photo_path = $6, updated_at = NOW() WHERE membership_id = $7',
            [$fullName, $dob, $phone, $address, $occupation, $photoPath, $membershipId]
        );

        $updatedMember = [
            'membershipId' => $membershipId,
            'fullName' => $fullName,
            'dob' => $dob,
            'phone' => $phone,
            'address' => $address,
            'occupation' => $occupation,
            'photoPath' => $photoPath,
            'dateIssued' => $existing['rows'][0]['dateIssued'],
        ];

        respond(['success' => true, 'member' => $updatedMember]);
    }

    if ($action === 'signin') {
        $phone = trim((string) ($input['phone'] ?? ''));
        $membershipId = trim((string) ($input['membershipId'] ?? ''));

        if ($phone === '' || $membershipId === '') {
            respond(['success' => false, 'error' => 'Phone number and Membership ID are required.'], 422);
        }

        $res = neonQuery(
            'SELECT membership_id AS "membershipId", full_name AS "fullName", dob, phone, address, occupation, photo_path AS "photoPath", date_issued AS "dateIssued", created_at AS "createdAt" FROM members WHERE membership_id = $1 AND phone = $2 LIMIT 1',
            [$membershipId, $phone]
        );

        if (empty($res['rows'])) {
            respond(['success' => false, 'error' => 'Invalid Membership ID or Phone Number.'], 401);
        }

        respond(['success' => true, 'member' => $res['rows'][0]]);
    }

    if ($action === 'submit_message') {
        $membershipId = trim((string) ($input['membershipId'] ?? ''));
        $fullName = trim((string) ($input['fullName'] ?? ''));
        $category = trim((string) ($input['category'] ?? ''));
        $messageText = trim((string) ($input['message'] ?? ''));

        if ($membershipId === '' || $fullName === '' || $category === '' || $messageText === '') {
            respond(['success' => false, 'error' => 'Membership ID, name, category, and message are required.'], 422);
        }

        $uid = uniqid('msg_', true);
        $createdAtLabel = date('d M Y, H:i');

        neonQuery(
            'INSERT INTO messages (message_uid, membership_id, full_name, category, message, created_at_label) VALUES ($1, $2, $3, $4, $5, $6)',
            [$uid, $membershipId, $fullName, $category, $messageText, $createdAtLabel]
        );

        $countRes = neonQuery('SELECT COUNT(*)::int AS total FROM messages');
        $totalCount = $countRes['rows'][0]['total'] ?? 1;

        respond([
            'success' => true,
            'item' => [
                'id' => $uid,
                'membershipId' => $membershipId,
                'fullName' => $fullName,
                'category' => $category,
                'message' => $messageText,
                'createdAt' => $createdAtLabel,
            ],
            'totalCount' => $totalCount,
        ], 201);
    }

    respond(['success' => false, 'error' => 'Unknown action.'], 400);
}

respond(['success' => false, 'error' => 'Method not allowed.'], 405);
