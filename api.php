<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$dataDir = __DIR__ . '/data';
$uploadsDir = __DIR__ . '/uploads';
$membersFile = $dataDir . '/members.json';
$messagesFile = $dataDir . '/messages.json';

if (!is_dir($dataDir)) {
    mkdir($dataDir, 0755, true);
}
if (!is_dir($uploadsDir)) {
    mkdir($uploadsDir, 0755, true);
}

/**
 * Read a JSON array file safely.
 */
function readJsonFile(string $path): array
{
    if (!file_exists($path)) {
        return [];
    }
    $raw = file_get_contents($path);
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * Write a JSON array file safely with locking.
 */
function writeJsonFile(string $path, array $data): bool
{
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    if ($json === false) {
        return false;
    }
    return file_put_contents($path, $json, LOCK_EX) !== false;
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
function generateMembershipId(array $existingMembers): string
{
    $year = date('Y');
    $existingIds = array_column($existingMembers, 'membershipId');
    for ($i = 0; $i < 50; $i++) {
        $num = str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
        $candidate = "MMRG-KN-{$year}-{$num}";
        if (!in_array($candidate, $existingIds, true)) {
            return $candidate;
        }
    }
    return "MMRG-KN-{$year}-" . substr((string) time(), -4);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $action = $_GET['action'] ?? '';

    if ($action === 'get_member') {
        $id = trim((string) ($_GET['id'] ?? ''));
        if ($id === '') {
            respond(['success' => false, 'error' => 'Membership ID is required.'], 400);
        }
        $members = readJsonFile($membersFile);
        foreach ($members as $member) {
            if (($member['membershipId'] ?? '') === $id) {
                respond(['success' => true, 'member' => $member]);
            }
        }
        respond(['success' => false, 'error' => 'Member not found.'], 404);
    }

    if ($action === 'get_messages') {
        $messages = readJsonFile($messagesFile);
        $messages = array_reverse($messages);
        respond(['success' => true, 'messages' => $messages, 'totalCount' => count($messages)]);
    }

    respond(['success' => true, 'status' => 'MMRG Supporters API is running.']);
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

        $members = readJsonFile($membersFile);
        $membershipId = generateMembershipId($members);

        $photoPath = $photo;
        if (str_starts_with($photo, 'data:image/')) {
            $savedPath = savePhotoDataUrl($photo, $membershipId, $uploadsDir);
            if ($savedPath !== null) {
                $photoPath = $savedPath;
            }
        }

        $member = [
            'membershipId' => $membershipId,
            'fullName' => $fullName,
            'dob' => $dob,
            'phone' => $phone,
            'address' => $address,
            'occupation' => $occupation,
            'photoPath' => $photoPath,
            'dateIssued' => date('d M Y'),
            'createdAt' => date('c'),
        ];

        $members[] = $member;
        if (!writeJsonFile($membersFile, $members)) {
            respond(['success' => false, 'error' => 'Failed to save registration data.'], 500);
        }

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

        $members = readJsonFile($membersFile);
        $updatedMember = null;

        foreach ($members as &$member) {
            if (($member['membershipId'] ?? '') === $membershipId) {
                $member['fullName'] = $fullName;
                $member['dob'] = $dob;
                $member['phone'] = $phone;
                $member['address'] = $address;
                $member['occupation'] = $occupation;
                $member['updatedAt'] = date('c');

                if ($photo !== '' && str_starts_with($photo, 'data:image/')) {
                    $savedPath = savePhotoDataUrl($photo, $membershipId, $uploadsDir);
                    if ($savedPath !== null) {
                        $member['photoPath'] = $savedPath;
                    }
                }
                $updatedMember = $member;
                break;
            }
        }
        unset($member);

        if ($updatedMember === null) {
            respond(['success' => false, 'error' => 'Member not found.'], 404);
        }

        if (!writeJsonFile($membersFile, $members)) {
            respond(['success' => false, 'error' => 'Failed to update member data.'], 500);
        }

        respond(['success' => true, 'member' => $updatedMember]);
    }

    if ($action === 'submit_message') {
        $membershipId = trim((string) ($input['membershipId'] ?? ''));
        $fullName = trim((string) ($input['fullName'] ?? ''));
        $category = trim((string) ($input['category'] ?? ''));
        $messageText = trim((string) ($input['message'] ?? ''));

        if ($membershipId === '' || $fullName === '' || $category === '' || $messageText === '') {
            respond(['success' => false, 'error' => 'Membership ID, name, category, and message are required.'], 422);
        }

        $messages = readJsonFile($messagesFile);
        $item = [
            'id' => uniqid('msg_', true),
            'membershipId' => $membershipId,
            'fullName' => $fullName,
            'category' => $category,
            'message' => $messageText,
            'createdAt' => date('d M Y, H:i'),
        ];

        $messages[] = $item;
        if (!writeJsonFile($messagesFile, $messages)) {
            respond(['success' => false, 'error' => 'Failed to save message.'], 500);
        }

        respond(['success' => true, 'item' => $item, 'totalCount' => count($messages)], 201);
    }

    respond(['success' => false, 'error' => 'Unknown action.'], 400);
}

respond(['success' => false, 'error' => 'Method not allowed.'], 405);
