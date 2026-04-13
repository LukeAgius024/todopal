// Wait for the DOM to fully load before running init
document.addEventListener("DOMContentLoaded", init)

const BASE_URI = 'http://localhost:8000/todopal/api/'; // Base URL for all API calls
let todos = []; // In-memory cache of the current user's todos
let userAccount = {}; // In-memory cache of the current user's account info

function init() {
    setInitialColorMode();
    updateNavbar();
    checkAndRedirect('home', loadTodos); // Redirect if not authenticated, otherwise load todos
}

// Applies the user's saved colour preference, or falls back to their OS preference
function setInitialColorMode() {
    let colorMode = localStorage.getItem('todopal_color')
    if (colorMode) {
        toggleColorMode(colorMode);
    } else {
        // Use the OS-level dark/light preference as the default
        toggleColorMode(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    }
}

//if user is logged in, display sign out button
function updateNavbar() {
    let token = localStorage.getItem('todopal_token'); // Check if a token exists in localStorage
    document.getElementById('accountBtn').style.display = token ? 'block' : 'none';
    document.getElementById('logoutBtn').style.display = token ? 'block' : 'none';
}

// Sets the Bootstrap theme, updates the toggle icon, and persists the choice
function toggleColorMode(mode) {
    document.documentElement.setAttribute('data-bs-theme', mode) // Applies Bootstrap's dark/light theme
    const switcher = document.getElementById('color-switch-area');
    if (mode === 'dark') {
        switcher.innerHTML = '<i class="bi-moon-stars-fill"></i>'; // Moon icon for dark mode
    } else {
        switcher.innerHTML = '<i class="bi-sun-fill"></i>'; // Sun icon for light mode
    }
    localStorage.setItem("todopal_color", mode); // Persist preference for next visit
}

// Dynamically loads an HTML partial file into the #mainContent element
async function showView(view) {
    if (view) { // Guard clause — do nothing if view is null/undefined/empty string
        
        return fetch(`includes/${view}.html`) // Fetch the HTML file e.g. includes/home.html
            .then(res => res.text())          // Parse the response body as plain text (the raw HTML string)
            .then(html => document.getElementById('mainContent').innerHTML = html); // Inject the HTML into the page
    }
    return null; // If no view was passed, return null instead of making a fetch request
}

// Validates a token and user against the API, then runs a callback with the result
async function isValidToken(token, user, cb) {
    return fetch(`${BASE_URI}token`, {
        headers: {
            'X-Api-Key': token,   // pass token in header (safer than URL)
            'X-Api-User': user    // pass user in header
        }
    })
    .then(res => res.json())           // parse response body as JSON (API returns JSON not HTML)
    .then(res => cb(res.data.valid));  // extract the valid boolean and pass it to the callback
    //              ↑
    //    expected response: { data: { valid: true/false } }
}

// Utility function — converts a plain JS object into a FormData object
// Used when sending data to the API via fetch POST/PUT requests
function getFormData(object) {
    const formData = new FormData(); // Create an empty FormData instance

    // Loop through each key in the object and append it to the FormData
    // e.g. { title: 'Buy milk' } → formData.append('title', 'Buy milk')
    Object.keys(object).forEach(key => formData.append(key, object[key]));

    return formData; // Return the filled FormData ready to be used as a fetch body
}

// Gatekeeper function — checks if the user is logged in before allowing access to a view
// redirect = the view to load if authenticated (e.g. 'home')
// cb = the function to run after the view loads (e.g. loadTodos)
function checkAndRedirect(redirect = null, cb = null) {
    
    let token = localStorage.getItem('todopal_token'); // Check if a token exists in localStorage

    if(!token) {
        // No token found — user has never logged in or cleared their storage
        // Load the login view and bind the login form logic
        // Pass redirect and cb so after login the user ends up in the right place
        showView('login').then(() => bindLogin(redirect, cb));
    } else {
        let user = localStorage.getItem('todopal_user') // Get the saved username for token validation

        // Token exists but we need to verify it is still valid with the API
        isValidToken(token, user, (valid) => {
            if(valid) {
                // Token is valid — user is authenticated
                // Load the requested view and run the callback
                // e.g. showView('home').then(loadTodos)
                showView(redirect).then(cb);    
            } else {
                // Token exists but is invalid or expired
                // Force back to login, passing redirect and cb so user ends up in right place after re-login
                showView('login').then(() => bindLogin(redirect, cb));
            }
        });
    }
}
// Attaches login form logic — redirect is where to go after login, cb is what to run after
function bindLogin(redirect, cb) {

    // Wait for the login form to be submitted
    document.getElementById('loginForm').addEventListener('submit', (evt) => {
        
        evt.preventDefault(); // Stop the form from reloading the page (default browser behaviour)

        // Send login credentials to the API
        fetch(`${BASE_URI}login`, {
            mode: 'cors',     // Allow cross origin requests (different domain/port)
            method: 'POST',   // POST because we are sending data (credentials)
            body: new FormData(document.getElementById('loginForm')) // Automatically grabs all form inputs (username, password)
        })
        .then(res => res.json())  // Unpack and parse the raw response into a usable JS object
        .then(res => {
            // Store the token and user returned by the API for future authenticated requests
            localStorage.setItem('todopal_token', res.data.token);
            localStorage.setItem('todopal_user', res.data.user);
            updateNavbar();
            // Navigate to the originally requested view and run the callback
            // e.g. showView('home').then(loadTodos)
            showView(redirect).then(cb);
        })
        .catch(err => {
            console.error(err); // log any errors (network, invalid JSON etc.)
            showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
        });
    });
}

// Binds the todo form logic to the home view
function bindHome() {

    // Wait for the todo form to be submitted
    document.getElementById('todoForm').addEventListener('submit', (evt) => {
        
        evt.preventDefault(); // Stop the form from reloading the page (default browser behaviour)

        // Grab all the form inputs into a FormData object immediately
        // !! captured HERE before the async operations start
        // by the time fetch runs the form might have been cleared/changed
        todoData = new FormData(document.getElementById('todoForm'));

        // Verify the user is still authenticated before creating a todo
        // if token is invalid → redirects to login instead of making the API call
        checkAndRedirect('home', () => {

            // Create a new todo by sending the form data to the API
            fetch(`${BASE_URI}todo`, {
                mode: 'cors',   // Allow cross origin requests
                method: 'POST', // POST because we are creating a new resource
                headers: {
                    // Send token and user with every authenticated request
                    // retrieved fresh from localStorage each time
                    'X-Api-Key': localStorage.getItem('todopal_token'),
                    'X-Api-User': localStorage.getItem('todopal_user')
                },
                body: todoData  // The form data containing the new todo details
            })
            .then(loadTodos)              // Reload the todo list to reflect the newly added todo
            .catch(err => {
                console.error(err); // log any errors (network, invalid JSON etc.)
                showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
            });
        })
    });
}

//Request ALL todos for the logged in user from API
function loadTodos() {

    // Verify authentication before fetching — redirects to login if token is invalid
    checkAndRedirect('home', () => {

        // Fetch all todos for the current user from the API
        fetch(`${BASE_URI}todo`, {
            mode: 'cors',
            method: 'GET', // GET because we are reading data, not modifying it
            headers: {
                'X-Api-Key': localStorage.getItem("todopal_token"), // authenticate the request
                'X-Api-User': localStorage.getItem("todopal_user")  // identify the user
            }
        })
        .then(res => res.json()) // unpack raw response into a usable JS object
        .then(res => {
            todos = res.data;  // store fetched todos in the global todos array
            displayTodos();    // render the todos into the DOM
            bindHome();        // wire up the todo form now that home view is loaded
        })
        .catch(err => {
            console.error(err); // log any errors (network, invalid JSON etc.)
            showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
        });
    });
}

//display all todos 
function displayTodos() {
    let html = ''; // start with empty string — will build up HTML here

    if (todos.length === 0) {
        // no todos exist — show friendly empty state message
        html = '<p>You Have no todos yet!</p>';
    } else {
        html = `<ul class="list-group">`; // open Bootstrap list group
        let arrId = 0; // manual index counter to reference todos by position in array

        // loop through each todo object in the global todos array
        for (const todo of todos) {
            html += `<li class="list-group-item" id="todo-${arrId}">
                <div class="row"> <!-- Bootstrap row — 3 columns: checkbox | content | delete -->

                    <!-- Col 1: Checkbox — ticked if todo is complete -->
                    <div class="col-1 d-flex justify-content-center align-items-center">
                        <input onclick="checkTodo(event, ${arrId})"          
                               class="form-check-input me-1 check-large" 
                               type="checkbox" 
                               value="" 
                               id="checkbox-${arrId}"                        
                               ${todo.complete ? 'checked' : ''}>            
                               <!-- checked attribute added if todo.complete is true -->
                    </div>

                    <!-- Col 9: Todo title and notes — strikethrough if complete -->
                    <div class="col-9">
                        
                        <label class="form-check-label ${todo.complete ? 'completed' : ''}" 
                               for="checkbox-${arrId}">   <!-- links label to checkbox -->
                            ${todo.title}
                        </label>
                        <br>
                        <small class="${todo.complete ? 'completed' : ''}">${todo.notes}</small>
                        <!-- 'completed' CSS class likely adds strikethrough styling -->
                    </div>

                    <!-- Col 1: Delete button — passes arrId so deleteTodo knows which todo -->
                    <div class="col-1 d-flex justify-content-center align-items-center">
                        <button onclick="deleteTodo(${arrId})" class="btn btn-danger">
                            <i class="bi bi-trash-fill"></i> <!-- Bootstrap trash icon -->
                        </button>
                    </div>

                     <!-- Col 1: Edit button — passes arrId so editTodo knows which todo -->
                    <div class="col-1 d-flex justify-content-center align-items-center">
                        <button onclick="editTodo(${arrId})" class="btn btn-primary" id="edit-btn-${arrId}">
                            <i class="bi bi-pencil"></i> <!-- Bootstrap edit icon -->
                        </button>
                    </div>
                </div>
            </li>`;
            arrId++; // increment counter for next todo
        }
        html += '</ul>' // close the list
    }
    document.getElementById('todo-items').innerHTML = html;     // inject built HTML into the DOM
}

function deleteTodo(localTodoId) {
    // Look up the full todo object from the local cache using its local index
    const todo = todos[localTodoId];

    // Guard: verify the user is authenticated before proceeding;
    // redirects to 'home' if not, otherwise runs the callback
    checkAndRedirect('home', () => {
        fetch(`${BASE_URI}todo/${todo.id}`, {
            mode: 'cors',      // enable cross-origin requests
            method: 'DELETE',
            headers: {
                'X-Api-Key': localStorage.getItem("todopal_token"), // authenticate the request
                'X-Api-User': localStorage.getItem("todopal_user")  // identify the user
            }
        })
        .then(loadTodos)                        // refresh the todo list on success
        .catch(err => {
            console.error(err); // log any errors (network, invalid JSON etc.)
            showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
        });
    });
}

// Called when a todo's checkbox is toggled
function checkTodo(evt, localTodoId) {
    // Look up the full todo object from the local cache using its local index
    const todo = todos[localTodoId];

    // Immediately update the local todo's completion state to match the checkbox
    todo.complete = evt.target.checked;

    // Guard: verify the user is authenticated before proceeding;
    // redirects to 'home' if not, otherwise runs the callback
    checkAndRedirect('home', () => {
        fetch(`${BASE_URI}todo/`, {
            mode: 'cors',       // enable cross-origin requests
            method: 'PATCH',    // partial update — only modifying the 'complete' field
            headers: {
                'X-Api-Key': localStorage.getItem("todopal_token"), // authenticate the request
                'X-Api-User': localStorage.getItem("todopal_user")  // identify the user
            },
            body: getFormData(todo)  // serialize the updated todo as form data for the request body
        })
        .then(loadTodos)                    // refresh the todo list on success
        .catch(err => {
            console.error(err); // log any errors (network, invalid JSON etc.)
            showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
        });
    });
}

//
function editTodo (localTodoId) {
    //get only the reference of the todo that we need to edit
    const localTodo = document.getElementById('todo-' + localTodoId);
    // Look up the full todo object from the local cache using its local index
    const todo = todos[localTodoId];
    // manual index counter to reference todos by position in array
    let arrId = 0; 
    
    //disable all the editing buttons of other todos 
    for (const t of todos) {
        if(arrId != localTodoId) {
            document.getElementById(`edit-btn-${arrId}`).disabled = true;
        }
        arrId ++;
    }

    //modifty the html, mainly replacing the static title and notes with input fields a
    // and the edit button with a save button
    localTodo.innerHTML = 
                `<div class="row"> <!-- Bootstrap row — 3 columns: checkbox | content | delete -->

                    <!-- Col 1: Checkbox — ticked if todo is complete -->
                    <div class="col-1 d-flex justify-content-center align-items-center">
                        <input onclick="checkTodo(event, ${localTodoId})"          
                               class="form-check-input me-1 check-large" 
                               type="checkbox" 
                               value="" 
                               id="checkbox-${localTodoId}"                        
                               ${todo.complete ? 'checked' : ''}>            
                               <!-- checked attribute added if todo.complete is true -->
                    </div>

                    <!-- Col 8: Todo title and notes — strikethrough if complete -->
                    <div class="col-9">
                        <input type="text" id="edit-title-${localTodoId}" value="${todo.title}" class="form-control-plaintext p-0 m-0 text-primary">
                        <input type="text" id="edit-notes-${localTodoId}" value="${todo.notes}" class="form-control-plaintext p-0 m-0 text-primary" style="font-size: 0.875em;">
                    </div>

                    <!-- Col 1: Delete button — passes arrId so deleteTodo knows which todo -->
                    <div class="col-1 d-flex justify-content-center align-items-center">
                        <button onclick="deleteTodo(${localTodoId})" class="btn btn-danger">
                            <i class="bi bi-trash-fill"></i> <!-- Bootstrap trash icon -->
                        </button>
                    </div>

                     <!-- Col 1: Edit button — passes arrId so editTodo knows which todo -->
                    <div class="col-1 d-flex justify-content-center align-items-center">
                        <button onclick="saveTodo(${localTodoId})" class="btn btn-success">
                            <i class="bi bi-save"></i> <!-- Bootstrap save icon -->
                        </button>
                    </div>
                </div>`;

}

function saveTodo(localTodoId) {
    // Look up the full todo object from the local cache using its local index
    const todo = todos[localTodoId];

    // Immediately update the local todo's title and note content to match the newly edited text.
    todo.title = document.getElementById(`edit-title-${localTodoId}`).value;
    todo.notes = document.getElementById(`edit-notes-${localTodoId}`).value;

    // Guard: verify the user is authenticated before proceeding;
    // redirects to 'home' if not, otherwise runs the callback
    checkAndRedirect('home', () => {
        fetch(`${BASE_URI}todo/`, {
            mode: 'cors',       // enable cross-origin requests
            method: 'PATCH',    // partial update — only modifying the 'title' and notes field
            headers: {
                'X-Api-Key': localStorage.getItem("todopal_token"), // authenticate the request
                'X-Api-User': localStorage.getItem("todopal_user")  // identify the user
            },
            body: getFormData(todo)  // serialize the updated todo as form data for the request body
        })
        .then(loadTodos)                    // refresh the todo list on success
        .catch(err => {
            console.error(err); // log any errors (network, invalid JSON etc.)
            showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
        });
    });
}

function registerUser() {
    // Navigate to the registration view, then set up the form once it's rendered
    showView('register').then(() => {

        // Listen for the form submission
        document.getElementById('registerForm').addEventListener('submit', (evt) => {
            evt.preventDefault(); // prevent the default browser form submission / page reload

            // Submit the registration form data to the API
            fetch(`${BASE_URI}user`, {
                mode: 'cors',    // enable cross-origin requests
                method: 'POST',  // create a new user resource
                body: new FormData(document.getElementById('registerForm')) // serialize form fields as multipart form data
            })
            // On success: navigate to the login view, then bind the login handler
            // targeting 'home' as the post-login destination, with bindHome as its callback
            .then(() => showView('login').then(() => bindLogin('home', loadTodos)))
            .catch(err => {
                console.error(err); // log any errors (network, invalid JSON etc.)
                showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
            });
        });
    });
}
function logoutUser() {
    let token = localStorage.getItem('todopal_token'); // Check if a token exists in localStorage

    if(token) {
        // Token is valid — user is authenticated
        // Submit the logout instruction to the API
        fetch(`${BASE_URI}logout`, {
            mode: 'cors',    // enable cross-origin requests
            method: 'POST',  // create a new user resource
            headers: {
                'X-Api-Key': token, // authenticate the request
                'X-Api-User': localStorage.getItem("todopal_user")  // identify the user
            }
        })
        .then(() => {
            localStorage.removeItem('todopal_token'); // clear token
            localStorage.removeItem('todopal_user');  // clear user
            updateNavbar();                           // hide logout button
            showView('login').then(() => bindLogin('home', loadTodos)); // redirect to login
        })
        .catch(err => {
            console.error(err); // log any errors (network, invalid JSON etc.)
            showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
        });        
    }
}

function loadAccount () {
    // Verify authentication before fetching — redirects to login if token is invalid
    checkAndRedirect('account', () => {

        // Fetch the account info of current user from the API
        fetch(`${BASE_URI}user`, {
            mode: 'cors',
            method: 'GET', // GET because we are reading data, not modifying it
            headers: {
                'X-Api-Key': localStorage.getItem("todopal_token"), // authenticate the request
                'X-Api-User': localStorage.getItem("todopal_user")  // identify the user
            }
        })
        .then(res => res.json()) // unpack raw response into a usable JS object
        .then(res => {
            userAccount = res.data;  // store fetched todos in the global todos array
            displayUser();    // render the todos into the DOM
        })
        .catch(err => {
            console.error(err); // log any errors (network, invalid JSON etc.)
            showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
        });
    });
}

function displayUser() {
    document.getElementById('accountEmail').value = userAccount.email;
    document.getElementById('accountAccessLevel').innerHTML = userAccount.accessLevel;
}

function updateEmail() {

    // Immediately update the User email address to match the newly edited text.
    userAccount.email = document.getElementById('accountEmail').value;

    // Guard: verify the user is authenticated before proceeding;
    // redirects to 'account' if not, otherwise runs the callback
    checkAndRedirect('account', () => {
        fetch(`${BASE_URI}user`, {
            mode: 'cors',       // enable cross-origin requests
            method: 'PATCH',    // partial update — only modifying the 'title' and notes field
            headers: {
                'X-Api-Key': localStorage.getItem("todopal_token"), // authenticate the request
                'X-Api-User': localStorage.getItem("todopal_user")  // identify the user
            },
            body: getFormData(userAccount)  // serialize the updated todo as form data for the request body
        })
        .then(res => res.json()) // unpack raw response into a usable JS object
        .then(res => {
            if(res.data) {
                userAccount = res.data;
                displayUser();
                showAlert('Email updated successfully!');
            } else {
                //API level errors (invalid data, server logic errors etc
                showAlert(res.error, 'danger');
            }
        })                  
        .catch(err => {
            console.error(err); // log any errors (network, invalid JSON etc.)
            showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
        });
    });
}

function updatePassword() {
    newPassword = document.getElementById('newPassword').value;
    confirmPassword = document.getElementById('confirmPassword').value;

    //check that both password content match
    if(newPassword === confirmPassword) {
        
        // Guard: verify the user is authenticated before proceeding;
        // redirects to 'account' if not, otherwise runs the callback
        checkAndRedirect('account', () => {
            fetch(`${BASE_URI}user`, {
                mode: 'cors',       // enable cross-origin requests
                method: 'PATCH',    // partial update — only modifying the 'title' and notes field
                headers: {
                    'X-Api-Key': localStorage.getItem("todopal_token"), // authenticate the request
                    'X-Api-User': localStorage.getItem("todopal_user")  // identify the user
                },
                body: getFormData({password: newPassword})  // serialize the updated todo as form data for the request body
            })
            .then(res => res.json()) // unpack raw response into a usable JS object
            .then(res => {
                if(res.data) {
                    userAccount = res.data;
                    displayUser();
                    showAlert('Password updated successfully!');
                } else {
                    //API level errors (invalid data, server logic errors etc
                    showAlert(res.error, 'danger');
                }
            })                  
            .catch(err => {
                console.error(err); // log any errors (network, invalid JSON etc.)
                showAlert(`An error occurred: ${err.message}. Please try again.`, 'danger');
            });
        });
    } else {
        showAlert('Passwords do not match. Please try again.', 'danger');
    }
}

function showAlert(message, type = 'success') {
    const alertArea = document.getElementById('alertArea');
    alertArea.className = `alert alert-${type}`;
    alertArea.textContent = message;
    alertArea.style.display = 'block';
    setTimeout(() => alertArea.style.display = 'none', 5000); // auto hide after 3 seconds
}