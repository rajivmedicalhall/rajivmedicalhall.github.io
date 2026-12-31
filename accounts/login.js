import { supabase } from './supabase.js';

const loginForm = document.getElementById('loginForm');
const emailInput = document.getElementById('emailInput');
const passwordInput = document.getElementById('passwordInput');
const togglePassword = document.getElementById('togglePassword');
const loginButton = document.getElementById('loginButton');
const loginStatus = document.getElementById('loginStatus');

function setStatus(message, type = '') {
    loginStatus.textContent = message;
    loginStatus.className = type ? `status-banner ${type}` : 'status-banner';
}

togglePassword.addEventListener('click', () => {
    const show = passwordInput.type === 'password';
    passwordInput.type = show ? 'text' : 'password';
    togglePassword.textContent = show ? 'Hide' : 'Show';
    togglePassword.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

const { data: { session } } = await supabase.auth.getSession();
if (session) {
    window.location.href = './adminPanel.html';
}

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email) {
        setStatus('Please enter your email address.', 'error');
        emailInput.focus();
        return;
    }

    if (!password) {
        setStatus('Please enter your password.', 'error');
        passwordInput.focus();
        return;
    }

    loginButton.disabled = true;
    loginButton.textContent = 'Signing in...';
    setStatus('');

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
        const msg = String(error.message || '').toLowerCase();
        const friendly = msg.includes('invalid login credentials')
            ? 'Incorrect email or password. Please try again.'
            : `Login failed: ${error.message}`;
        setStatus(friendly, 'error');
        loginButton.disabled = false;
        loginButton.textContent = 'Log In';
        return;
    }

    setStatus('Login successful. Opening Admin Panel...', 'success');
    window.location.href = './adminPanel.html';
});
