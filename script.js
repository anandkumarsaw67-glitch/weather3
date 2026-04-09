// script.js

// --- Configuration ---
// REPLACE THIS WITH YOUR OPENWEATHER API KEY
const OPENWEATHER_API_KEY = 'fbc967d287abb657abc7701216ebd59d'; 

// State
let isMetric = true;
let isDarkTheme = false;
let currentWeatherData = null;
let savedLocations = JSON.parse(localStorage.getItem('savedLocations')) || [];
const MAX_SAVED_LOCATIONS = 3;

// DOM Elements
const body = document.body;
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const themeIcon = document.getElementById('theme-icon');
const unitToggleBtn = document.getElementById('unit-toggle-btn');
const unitDisplay = document.getElementById('unit-display');
const currentLocationBtn = document.getElementById('current-location-btn');
const locationInput = document.getElementById('location-input');
const searchSuggestions = document.getElementById('search-suggestions');

const loader = document.getElementById('loader');
const errorMessage = document.getElementById('error-message');
const errorText = document.getElementById('error-text');
const currentWeatherSection = document.getElementById('current-weather');
const forecastSection = document.getElementById('forecast-section');

// Current Weather Elements
const cityNameEl = document.getElementById('city-name');
const dateTimeEl = document.getElementById('date-time');
const mainWeatherIconEl = document.getElementById('main-weather-icon');
const temperatureEl = document.getElementById('temperature');
const mainUnitSymbol = document.getElementById('main-unit-symbol');
const weatherDescriptionEl = document.getElementById('weather-description');
const humidityEl = document.getElementById('humidity');
const windSpeedEl = document.getElementById('wind-speed');
const feelsLikeEl = document.getElementById('feels-like');
const saveLocationBtn = document.getElementById('save-location-btn');
const saveIcon = document.getElementById('save-icon');
const saveText = document.getElementById('save-text');

// Forecast and Saved Elements
const forecastContainer = document.getElementById('forecast-container');
const savedLocationsGrid = document.getElementById('saved-locations-grid');
const noSavedMsg = document.getElementById('no-saved-msg');

// --- Initialization ---
function init() {
    // Load theme preference
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        toggleTheme();
    }
    
    // Load unit preference
    const savedUnit = localStorage.getItem('unit');
    if (savedUnit === 'imperial') {
        toggleUnit();
    }

    renderSavedLocations();
    updateDateTime();
    setInterval(updateDateTime, 60000); // Update time every minute

    // Try to get current location automatically on load
    fetchWeatherByGeolocation();

    // Auto refresh every 15 mins
    setInterval(() => {
        if (currentWeatherData) {
            fetchWeather(currentWeatherData.coord.lat, currentWeatherData.coord.lon);
        }
    }, 15 * 60 * 1000);

    // Setup autocomplete if Google API is loaded
    setupAutocomplete();
}

// --- Event Listeners ---
themeToggleBtn.addEventListener('click', toggleTheme);
unitToggleBtn.addEventListener('click', () => {
    toggleUnit();
    if (currentWeatherData) {
        // Re-render data with new units
        updateCurrentWeatherUI(currentWeatherData);
        // Refresh forecast
        fetchForecast(currentWeatherData.coord.lat, currentWeatherData.coord.lon);
        // Re-render saved locations
        renderSavedLocations();
    }
});
currentLocationBtn.addEventListener('click', fetchWeatherByGeolocation);

saveLocationBtn.addEventListener('click', () => {
    if (!currentWeatherData) return;
    
    const locationObj = {
        name: currentWeatherData.name,
        lat: currentWeatherData.coord.lat,
        lon: currentWeatherData.coord.lon
    };

    if (isLocationSaved(locationObj.name)) {
        removeSavedLocation(locationObj.name);
    } else {
        if (savedLocations.length >= MAX_SAVED_LOCATIONS) {
            alert(`You can only save up to ${MAX_SAVED_LOCATIONS} locations.`);
            return;
        }
        savedLocations.push(locationObj);
        localStorage.setItem('savedLocations', JSON.stringify(savedLocations));
    }
    updateSaveButtonState(locationObj.name);
    renderSavedLocations();
});

locationInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        const query = locationInput.value.trim();
        if (query) {
            fetchWeatherByCityName(query);
            locationInput.blur();
        }
    }
});

// --- Theme and Unit Logic ---
function toggleTheme() {
    isDarkTheme = !isDarkTheme;
    if (isDarkTheme) {
        body.classList.add('theme-dark');
        themeIcon.classList.replace('fa-moon', 'fa-sun');
        localStorage.setItem('theme', 'dark');
    } else {
        body.classList.remove('theme-dark');
        themeIcon.classList.replace('fa-sun', 'fa-moon');
        localStorage.setItem('theme', 'light');
    }
}

function toggleUnit() {
    isMetric = !isMetric;
    unitDisplay.textContent = isMetric ? '°C' : '°F';
    localStorage.setItem('unit', isMetric ? 'metric' : 'imperial');
}

// --- Time and Date ---
function updateDateTime() {
    const now = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' };
    dateTimeEl.textContent = now.toLocaleDateString('en-US', options);
}

// --- API Calls ---
async function fetchWeatherByGeolocation() {
    if ("geolocation" in navigator) {
        showLoader();
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;
                await fetchWeather(lat, lon);
            },
            (error) => {
                showError("Location access denied or unavailable.");
            }
        );
    } else {
        showError("Geolocation is not supported by your browser.");
    }
}

async function fetchWeatherByCityName(city) {
    if (!OPENWEATHER_API_KEY || OPENWEATHER_API_KEY === 'YOUR_OPENWEATHER_API_KEY') {
        showError("Please set your OpenWeather API key in script.js");
        return;
    }
    
    showLoader();
    try {
        const geoUrl = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(city)}&limit=1&appid=${OPENWEATHER_API_KEY}`;
        const geoResponse = await fetch(geoUrl);
        const geoData = await geoResponse.json();
        
        if (geoData.length === 0) throw new Error("City not found");
        
        const { lat, lon } = geoData[0];
        await fetchWeather(lat, lon);
        locationInput.value = '';
    } catch (err) {
        showError(err.message);
    }
}

async function fetchWeather(lat, lon) {
    if (!OPENWEATHER_API_KEY || OPENWEATHER_API_KEY === 'YOUR_OPENWEATHER_API_KEY') {
        showError("Please set your OpenWeather API key in script.js");
        return;
    }

    try {
        const units = isMetric ? 'metric' : 'imperial';
        const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=${units}&appid=${OPENWEATHER_API_KEY}`;
        
        const response = await fetch(weatherUrl);
        if (!response.ok) throw new Error("Failed to fetch weather data");
        
        const data = await response.json();
        currentWeatherData = data;
        
        updateCurrentWeatherUI(data);
        await fetchForecast(lat, lon);
        
        hideLoader();
    } catch (err) {
        showError(err.message);
    }
}

async function fetchForecast(lat, lon) {
    try {
        const units = isMetric ? 'metric' : 'imperial';
        const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=${units}&appid=${OPENWEATHER_API_KEY}`;
        
        const response = await fetch(forecastUrl);
        if (!response.ok) throw new Error("Failed to fetch forecast data");
        
        const data = await response.json();
        updateForecastUI(data);
    } catch (err) {
        console.error("Forecast Error:", err);
    }
}

async function getSavedLocationWeather(lat, lon) {
    if (!OPENWEATHER_API_KEY || OPENWEATHER_API_KEY === 'YOUR_OPENWEATHER_API_KEY') return null;
    
    try {
        const units = isMetric ? 'metric' : 'imperial';
        const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=${units}&appid=${OPENWEATHER_API_KEY}`;
        const response = await fetch(weatherUrl);
        if (!response.ok) return null;
        return await response.json();
    } catch (err) {
        return null;
    }
}

// --- UI Updates ---
function updateCurrentWeatherUI(data) {
    cityNameEl.textContent = data.name;
    temperatureEl.textContent = Math.round(data.main.temp);
    mainUnitSymbol.textContent = isMetric ? '°C' : '°F';
    weatherDescriptionEl.textContent = data.weather[0].description;
    humidityEl.textContent = `${data.main.humidity}%`;
    
    // Wind speed: m/s for metric, mph for imperial
    const windUnit = isMetric ? 'm/s' : 'mph';
    windSpeedEl.textContent = `${data.wind.speed.toFixed(1)} ${windUnit}`;
    feelsLikeEl.textContent = `${Math.round(data.main.feels_like)}°`;

    // Icon setup
    const iconClass = getWeatherIcon(data.weather[0].icon);
    mainWeatherIconEl.innerHTML = `<i class="${iconClass}"></i>`;

    // Background setup
    updateBackground(data.weather[0].icon);

    // Save button state
    updateSaveButtonState(data.name);

    currentWeatherSection.classList.remove('hidden');
}

function updateForecastUI(data) {
    forecastContainer.innerHTML = '';
    
    // Filter for one reading per day (e.g., around noon)
    const dailyData = data.list.filter(item => item.dt_txt.includes('12:00:00'));
    
    dailyData.slice(0, 5).forEach(day => {
        const date = new Date(day.dt * 1000);
        const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
        const iconClass = getWeatherIcon(day.weather[0].icon);
        const temp = Math.round(day.main.temp);
        
        const card = document.createElement('div');
        card.className = 'forecast-card';
        card.innerHTML = `
            <span class="forecast-day">${dayName}</span>
            <i class="${iconClass} forecast-icon"></i>
            <span class="forecast-temp">${temp}°${isMetric ? 'C' : 'F'}</span>
        `;
        forecastContainer.appendChild(card);
    });

    forecastSection.classList.remove('hidden');
}

async function renderSavedLocations() {
    savedLocationsGrid.innerHTML = '';
    
    if (savedLocations.length === 0) {
        noSavedMsg.classList.remove('hidden');
        return;
    }
    
    noSavedMsg.classList.add('hidden');
    
    for (const loc of savedLocations) {
        const weatherData = await getSavedLocationWeather(loc.lat, loc.lon);
        
        const card = document.createElement('div');
        card.className = 'saved-card';
        card.addEventListener('click', () => {
            fetchWeather(loc.lat, loc.lon);
        });

        const tempStr = weatherData ? `${Math.round(weatherData.main.temp)}°` : '--°';
        const descStr = weatherData ? weatherData.weather[0].description : 'Unknown';
        
        card.innerHTML = `
            <div class="saved-card-info">
                <span class="saved-card-city">${loc.name}</span>
                <span class="saved-card-weather">${descStr}</span>
            </div>
            <div class="saved-card-temp">${tempStr}</div>
            <button class="remove-loc-btn" data-name="${loc.name}" aria-label="Remove location">
                <i class="fa-solid fa-xmark"></i>
            </button>
        `;
        
        savedLocationsGrid.appendChild(card);
    }

    // Attach remove handlers
    document.querySelectorAll('.remove-loc-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation(); // prevent card click
            removeSavedLocation(e.currentTarget.dataset.name);
        });
    });
}

function updateSaveButtonState(cityName) {
    if (isLocationSaved(cityName)) {
        saveLocationBtn.classList.add('saved');
        saveIcon.classList.replace('fa-regular', 'fa-solid');
        saveText.textContent = 'Saved';
    } else {
        saveLocationBtn.classList.remove('saved');
        saveIcon.classList.replace('fa-solid', 'fa-regular');
        saveText.textContent = 'Save Location';
    }
}

function updateBackground(iconCode) {
    body.className = isDarkTheme ? 'theme-dark' : ''; // Reset classes
    
    if (iconCode.includes('d')) {
        // Daytime
        if (['01d', '02d'].includes(iconCode)) body.classList.add('bg-sunny');
        else if (['03d', '04d'].includes(iconCode)) body.classList.add('bg-cloudy');
        else if (['09d', '10d', '11d'].includes(iconCode)) body.classList.add('bg-rainy');
        else body.classList.add('bg-default');
    } else {
        // Nighttime
        body.classList.add('bg-night');
    }
}

// --- Helpers ---
function isLocationSaved(name) {
    return savedLocations.some(loc => loc.name === name);
}

function removeSavedLocation(name) {
    savedLocations = savedLocations.filter(loc => loc.name !== name);
    localStorage.setItem('savedLocations', JSON.stringify(savedLocations));
    if (currentWeatherData && currentWeatherData.name === name) {
        updateSaveButtonState(name);
    }
    renderSavedLocations();
}

function showLoader() {
    loader.classList.remove('hidden');
    errorMessage.classList.add('hidden');
    currentWeatherSection.classList.add('hidden');
    forecastSection.classList.add('hidden');
}

function hideLoader() {
    loader.classList.add('hidden');
}

function showError(msg) {
    hideLoader();
    errorMessage.classList.remove('hidden');
    errorText.textContent = msg;
    currentWeatherSection.classList.add('hidden');
    forecastSection.classList.add('hidden');
}

function getWeatherIcon(iconCode) {
    const iconMap = {
        '01d': 'fa-solid fa-sun',
        '01n': 'fa-solid fa-moon',
        '02d': 'fa-solid fa-cloud-sun',
        '02n': 'fa-solid fa-cloud-moon',
        '03d': 'fa-solid fa-cloud',
        '03n': 'fa-solid fa-cloud',
        '04d': 'fa-solid fa-cloud',
        '04n': 'fa-solid fa-cloud',
        '09d': 'fa-solid fa-cloud-showers-heavy',
        '09n': 'fa-solid fa-cloud-showers-heavy',
        '10d': 'fa-solid fa-cloud-sun-rain',
        '10n': 'fa-solid fa-cloud-moon-rain',
        '11d': 'fa-solid fa-cloud-bolt',
        '11n': 'fa-solid fa-cloud-bolt',
        '13d': 'fa-regular fa-snowflake',
        '13n': 'fa-regular fa-snowflake',
        '50d': 'fa-solid fa-smog',
        '50n': 'fa-solid fa-smog',
    };
    return iconMap[iconCode] || 'fa-solid fa-cloud';
}

function setupAutocomplete() {
    let timeoutId;

    locationInput.addEventListener('input', (e) => {
        clearTimeout(timeoutId);
        const query = e.target.value.trim();
        
        if (!query) {
            searchSuggestions.innerHTML = '';
            searchSuggestions.classList.add('hidden');
            return;
        }

        timeoutId = setTimeout(async () => {
            if (!OPENWEATHER_API_KEY || OPENWEATHER_API_KEY === 'YOUR_OPENWEATHER_API_KEY') return;
            
            try {
                const geoUrl = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(query)}&limit=5&appid=${OPENWEATHER_API_KEY}`;
                const response = await fetch(geoUrl);
                const data = await response.json();
                
                searchSuggestions.innerHTML = '';
                
                if (data.length === 0) {
                    searchSuggestions.classList.add('hidden');
                    return;
                }

                data.forEach(place => {
                    const li = document.createElement('li');
                    const locName = place.state ? `${place.name}, ${place.state}, ${place.country}` : `${place.name}, ${place.country}`;
                    li.textContent = locName;
                    li.addEventListener('click', () => {
                        locationInput.value = '';
                        searchSuggestions.innerHTML = '';
                        searchSuggestions.classList.add('hidden');
                        fetchWeather(place.lat, place.lon);
                    });
                    searchSuggestions.appendChild(li);
                });
                
                searchSuggestions.classList.remove('hidden');
            } catch (err) {
                console.error("Autocomplete Error:", err);
            }
        }, 500);
    });

    // Close suggestions when clicking outside
    document.addEventListener('click', (e) => {
        if (!locationInput.contains(e.target) && !searchSuggestions.contains(e.target)) {
            searchSuggestions.classList.add('hidden');
        }
    });
}

// Start app
init();
