<?php
// controller.php - The Dispatcher (v2025)
header('Content-Type: application/json');

if (!is_dir('logs')) {
    mkdir('logs', 0777, true);
}

// --- Helper Functions ---

/**
 * Get a proxy. Implements "sticky" logic by simply selecting one.
 * In a more advanced system, this would lock the proxy for the session.
 * @return string|null The selected proxy string or null if none are available.
 */
function getStickyProxy() {
    $proxies = file('proxies.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (empty($proxies)) {
        return null;
    }
    return $proxies[array_rand($proxies)];
}


// --- API Endpoints ---

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);

    // Basic validation
    $required = ['keyword', 'target_url', 'minScroll', 'maxScroll', 'minDwell', 'maxDwell'];
    foreach ($required as $field) {
        if (!isset($data[$field]) || $data[$field] === '') {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => "Missing required field: $field"]);
            exit;
        }
    }

    $proxy = getStickyProxy();
    if (!$proxy) {
        http_response_code(500);
        echo json_encode(['status' => 'error', 'message' => 'Proxy list is empty or unreadable.']);
        exit;
    }

    $missionId = 'mission_' . time() . '_' . uniqid();
    $logFile = "logs/{$missionId}.log";

    // Construct the command with the new arguments
    $command = sprintf(
        'node engine.js %s %s %s --minScroll %d --maxScroll %d --minDwell %d --maxDwell %d > %s 2>&1 &',
        escapeshellarg($proxy),
        escapeshellarg($data['keyword']),
        escapeshellarg($data['target_url']),
        (int)$data['minScroll'],
        (int)$data['maxScroll'],
        (int)$data['minDwell'],
        (int)$data['maxDwell'],
        $logFile
    );

    exec($command);

    echo json_encode(['status' => 'success', 'message' => 'Mission launched.', 'missionId' => $missionId, 'logFile' => $logFile]);
}

elseif ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['log'])) {
    $logFile = 'logs/' . basename($_GET['log']);
    if (file_exists($logFile)) {
        echo json_encode(['status' => 'success', 'log' => file_get_contents($logFile)]);
    } else {
        // It's not an error if the log file isn't created yet
        echo json_encode(['status' => 'pending', 'log' => 'Waiting for log file to be created...']);
    }
}

elseif ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['status'])) {
    $proxies = @file('proxies.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    $proxyCount = $proxies ? count($proxies) : 0;
    // For this simulation, we assume all proxies are online.
    echo json_encode(['status' => 'success', 'total_proxies' => $proxyCount, 'active_proxies' => $proxyCount]);
}

elseif ($_SERVER['REQUEST_METHOD'] === 'GET' && !isset($_GET['log']) && !isset($_GET['status'])) {
    // Get the latest log file to show on page load
    $log_files = glob('logs/mission_*.log');
    if ($log_files) {
        usort($log_files, fn($a, $b) => filemtime($b) <=> filemtime($a));
        echo json_encode(['status' => 'success', 'latest_log' => basename($log_files[0])]);
    } else {
        echo json_encode(['status' => 'success', 'latest_log' => null]);
    }
}
?>