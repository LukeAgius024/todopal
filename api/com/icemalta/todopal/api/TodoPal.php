<?php
require 'com/icemalta/todopal/model/User.php';
require 'com/icemalta/todopal/model/AccessToken.php';
require 'com/icemalta/todopal/model/Todo.php';
require 'com/icemalta/todopal/util/ApiUtil.php';
use com\icemalta\todopal\model\{User, AccessToken, Todo};
use com\icemalta\todopal\util\ApiUtil;

cors();


$endPoints = []; // List of endpoints
$requestData = []; // Data received by endpoints
header("Content-Type: application/json; charset=UTF-8");

/* Common part of all endpoints */
$BASE_URI = '/todopal/api';

function sendResponse(mixed $data = null, int $code = 200, mixed $error = null): void
{
    if(!is_null($data)) {
        $response['data'] = $data;
    }
    if(!is_null($error)) {
        $response['error'] = $error;
    }
    echo json_encode($response, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    http_response_code($code);
} 


function checkToken(array $requestData): bool
{
    if (!isset($requestData["user"]) || !isset($requestData["token"])) {
        return false;
    }
    $token = new AccessToken($requestData['user'], $requestData['token']);
    //check token that it is valid and not expired
    return AccessToken::verify($token);
}
 
/* Process data received with the request */
$requestMethod = $_SERVER['REQUEST_METHOD'];
switch($requestMethod) {
    case 'GET':
        $requestData = $_GET;
        break;
    case 'POST':
        $requestData = $_POST;
        break;
    case 'PATCH':
        parse_str(file_get_contents('php://input'), $requestData);
        ApiUtil::parse_raw_http_request($requestData); // Convert raw data to an array
        $requestData = is_array($requestData) ? $requestData : [];
        break;
    case 'DELETE':
        break;
    default:
        sendResponse(null, 405, 'Method not allowed.');
}

/* Determine Endpoint - Routing */
$parsedURI = parse_url($_SERVER['REQUEST_URI']); // Get the address from PHP
$path = explode('/', trim(str_replace($BASE_URI, "", $parsedURI["path"]), '/'));
// ---- FIX STARTS HERE ---
// git fetch origin && git checkout origin/main -- docker-compose.yml docker/conf/api.conf docker/conf/client.conf client/js/todopal.js
$endPoint = $path[0] ?? '';
$requestData['dataId'] = isset($path[1]) ? $path[1] : null;
if (empty($endPoint)) {
    $endPoint = '/';
}

/* Token Handling Goes Here */
// This code checks the header for X-API-USER and X-API-KEY (token)
// If it finds them it adds them to $requestData
if (isset($_SERVER["HTTP_X_API_USER"])) {
    $requestData["user"] = $_SERVER["HTTP_X_API_USER"];
}
if (isset($_SERVER["HTTP_X_API_KEY"])) {
    $requestData["token"] = $_SERVER["HTTP_X_API_KEY"];
}

/* Endpoint Handlers */
$endPoints['/'] = function(string $requestMethod, array $requestData): void {
    sendResponse('Welcome to the TodPal API!');
};

$endPoints['404'] = function (string $requestMethod, array $requestData): void {
    sendResponse(null, 404, "Endpoint " . $requestData["endPoint"] . " not found.");
};

$endPoints['user'] = function (string $requestMethod, array $requestData): void {
    
    if ($requestMethod === 'GET') {
        // Delete a user
        if (checkToken($requestData)) { 
            //get the current user id which is logged in
            $userId = $requestData['user'];
            //load the current user object from the db
            $dbUser = User::loadSingle($userId);
            if($dbUser === null) {
                sendResponse(null, 404, 'Requested User is not available.');
            } else {
                sendResponse($dbUser);
            }
        } else {
            //token has expired or is invalid
            sendResponse(null, 403, 'Missing, invalid or expired token.');
        }
    } elseif ($requestMethod === 'POST') {
        // Register a new user
        $email = $requestData['email'];
        $password = $requestData['password'];
        $user = new User($email, $password);
        $user = User::save($user);
        sendResponse($user, 201);
    } elseif ($requestMethod === 'PATCH') {
        //check if token is valid 
        if (checkToken($requestData)) { 
            //get the current user id which is logged in
            $userId = $requestData['user'];
            //load the current user object from the db
            $dbUser = User::loadSingle($userId);
            if($dbUser === null) {
                sendResponse(null, 404, 'Requested User is not available.');
            } else {
                $email = $requestData['email'] ?? null;
                $password = $requestData['password'] ?? null;
                //check that a new password or email was sent in the request body
                if(empty($password) && empty($email)) {
                    sendResponse(null, 400, 'At least one field (email or password) is required.');
                    return;
                }
                if(!empty($email)) {
                    $dbUser->setEmail($email);
                }
                if(!empty($password)) {
                    $dbUser->setPassword(password_hash($password, PASSWORD_DEFAULT));
                }
                
                $updatedUser = User::save($dbUser);
                sendResponse($updatedUser);
            }
        } else {
            //token has expired or is invalid
            sendResponse(null, 403, 'Missing, invalid or expired token.');
        }
    } elseif ($requestMethod === 'DELETE') {
        // Delete a user
        if (checkToken($requestData)) { 
            //get the current user id which is logged in
            $userId = $requestData['user'];
            //load the current user object from the db
            $dbUser = User::loadSingle($userId);
            if($dbUser === null) {
                sendResponse(null, 404, 'Requested User is not available.');
            } else {
                $result = User::delete($dbUser);
                sendResponse('User Deleted Successfully');
            }
        } else {
            //token has expired or is invalid
            sendResponse(null, 403, 'Missing, invalid or expired token.');
        }
    } else {
        sendResponse(null, 405, 'Method not allowed.');
    }
};

$endPoints['login'] = function (string $requestMethod, array $requestData): void {
    if ($requestMethod === 'POST') {
        // Login the user
        $email = $requestData['email'];
        $password = $requestData['password'];
        $user = new User($email, $password);
        $user = User::authenticate($user);
        if ($user) {
            // Login was successful
            $token = new AccessToken($user->getId());
            $token = AccessToken::save($token);
            sendResponse(['user' => $user->getId(), 'token' => $token->getToken() ]);
        } else {
            // Login failed
            sendResponse(null, 401, 'Login failed.');
        }
    } else {
        sendResponse(null, 405, 'Method not allowed.');
    }
};

$endPoints['logout'] = function (string $requestMethod, array $requestData): void {
    if ($requestMethod === 'POST') {
        // User wants to logout
        if (checkToken($requestData)) {
            // User is logged in, let's log them out
            $userId = $requestData['user'];
            $token = new AccessToken($userId);
            $token = AccessToken::delete($token);
            sendResponse('You have been logged out.');
        } else {
            sendResponse(null, 403, 'Missing, invalid or expired token.');
        }
    } else {
        sendResponse(null, 405, 'Method not allowed.');
    }
};

$endPoints['token'] = function (string $requestMethod, array $requestData): void {
    if ($requestMethod === 'GET') {
        if (checkToken($requestData)) {
            // Token is valid
            sendResponse(['valid' => true, 'token' => $requestData['token']]);
        } else {
            // Token is not valid
            sendResponse(['valid' => false, 'token' => $requestData['token']]);
        }
    } else {
        sendResponse(null, 405, 'Method not allowed.');
    }
};

$endPoints["todo"] = function (string $requestMethod, array $requestData): void {
    if (checkToken($requestData)) { //You need to be logged in to do todos
     
        $userId = $requestData['user'];    
        
        if ($requestMethod === 'GET') {
            // Get a specific todo
            if($requestData['dataId']){
                $wantedTodo = new Todo(todoUserId: $userId, todoId: $requestData['dataId']);
                $dbTodo = Todo::loadSingle($wantedTodo);
                if($dbTodo === null) {
                    sendResponse(null, 404, 'Requested Todo is not available.');
                } else {
                    sendResponse($dbTodo);
                }
            } else {
                // Get all todos
                $todo = new Todo($userId);
                $todos = Todo::load($todo);
                sendResponse($todos);
            }
        } elseif ($requestMethod === 'POST') {
            // Add a todo
            $title = $requestData['title'];
            $notes = $requestData['notes'];
            $todo = new Todo($userId, $title, $notes);
            $todo = Todo::save($todo);
            sendResponse($todo, 201);
        } elseif ($requestMethod === 'PATCH') {
            // Edit a todo
            $title = $requestData['title'];
            $notes = $requestData['notes'];
            $id = $requestData['id'];
            $complete = filter_var($requestData['complete'], FILTER_VALIDATE_BOOLEAN);
            $todo = new Todo($userId, $title, $notes, 0, $complete, $id);
            $todo = Todo::save($todo);
            sendResponse($todo);            
        } elseif ($requestMethod === 'DELETE') {
            $todoId = $requestData['dataId'];
            $todo = new Todo(todoUserId: $userId, todoId: $todoId);
            $todo = Todo::delete($todo);
            sendResponse('Todo Deleted Successfully');
        } else {
            sendResponse(null, 405, 'Method not allowed.');
        }

    } else {
        sendResponse(null, 403, 'Missing, invalid or expired token.');
    }
};

function cors() {
    //Allow from any origin
    if(isset($_SERVER['HTTP_ORIGIN'])) {
        // Decide if the origin in $_SERVER['HTTP_ORIGIN'] is one
        // you want to allow, and if so:
        header("Access-Control-Allow-Origin: {$_SERVER['HTTP_ORIGIN']}");//to update for production and restrict origins
        header('Access-Control-Allow-Credentials: true');
        header('Access-Control-Max-Age: 86400'); // cache for 1 day
    }
    
    if($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    
        if(isset($_SERVER['HTTP_ACCESS_CONTROL_REQUEST_METHOD']))
            //may also be using PUT, Patch, HEAD etc 
            header("Access-Control-Allow-Methods: GET, POST, OPTIONS, PATCH, DELETE");

        if(isset($_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS']))
            header("Access-Control-Allow-Headers: {$_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS']}");//to update for production and restrict headers
    
        exit(0);
    }
}

/* Run the function associated with the endpoint we received */
try {
    if (isset($endPoints[$endPoint])) {
        $endPoints[$endPoint]($requestMethod, $requestData); // call the function
    } else {
        $endPoints['404']($requestMethod, array("endPoint" => $endPoint));
    }
} catch (Exception | Error $e) {
    sendResponse(null, 500, $e->getMessage());
}
