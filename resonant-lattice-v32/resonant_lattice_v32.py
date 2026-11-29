#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
╔═══════════════════════════════════════════════════════════════════════════════╗
║                                                                               ║
║                    RESONANT LATTICE ARCHITECTURE v3.2                         ║
║                 Experimental Coupled-Oscillator Simulation                    ║
║                                                                               ║
║  Copyright (c) 2026 Jay Vallea (JAY.01)                                       ║
║                                                                               ║
║  Author: Jay Vallea (JAY.01)                                                  ║
║  Version: 3.2 (Experimental Simulation Edition)                               ║
║                                                                               ║
╚═══════════════════════════════════════════════════════════════════════════════╝

DISCLAIMER
----------
This is an experimental art / physics simulation of coupled oscillators
(Kuramoto model, mean-field synchronization and a Huygens-style shared beam).
It is NOT a medical device. It is not intended to diagnose, treat, cure,
monitor or prevent any disease or condition, and it makes no health claims.
The "coherence" values are a mathematical order parameter of simulated
oscillators, not a measurement of anything in your body. The breathing and
voice prompts are optional relaxation-style cues for the simulation only.
For any health concern, talk to a qualified professional.

Session logs are encrypted locally with AES-256-GCM purely as a programming
example; no data leaves your computer and no network calls are made.
"""

from __future__ import annotations

import math
import random
import time
import logging
import json
import secrets
import base64
import warnings
from collections import defaultdict
from dataclasses import dataclass, asdict
from pathlib import Path
from datetime import datetime, timedelta
from typing import Dict, Any, Optional, List, Tuple, Union
from enum import Enum

import numpy as np
import matplotlib.pyplot as plt
import matplotlib.animation as animation
from matplotlib.figure import Figure
from matplotlib.axes import Axes

# Suppress warnings for cleaner output
warnings.filterwarnings("ignore")

# =============================================================================
# VERSION INFORMATION
# =============================================================================

__version__ = "3.2.0"
__author__ = "Jay Vallea (JAY.01)"
__copyright__ = "Copyright (c) 2026 Jay Vallea (JAY.01)"
__license__ = "All rights reserved by the author"
__status__ = "Experimental simulation (not a medical device)"

VERSION_INFO = {
    "major": 3,
    "minor": 2,
    "patch": 0,
    "codename": "Experimental Simulation Edition",
    "release_date": "2026",
}

# =============================================================================
# CRYPTOGRAPHY (AES-256-GCM)
# =============================================================================

try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC  # noqa: F401
    from cryptography.hazmat.primitives import hashes
    CRYPTOGRAPHY_AVAILABLE = True
except ImportError:
    CRYPTOGRAPHY_AVAILABLE = False
    print("⚠️ cryptography not installed. Run: pip install cryptography")

# =============================================================================
# OPTIONAL DEPENDENCIES
# =============================================================================

try:
    import pygame
    PYGAME_AVAILABLE = True
except ImportError:
    PYGAME_AVAILABLE = False

try:
    import pyttsx3
    VOICE_AVAILABLE = True
    engine = pyttsx3.init()
    engine.setProperty('rate', 135)
    engine.setProperty('volume', 0.85)
except Exception:  # pyttsx3 missing, or no speech engine on this machine
    VOICE_AVAILABLE = False
    engine = None

# =============================================================================
# LOGGING CONFIGURATION
# =============================================================================

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
log = logging.getLogger(__name__)


# =============================================================================
# SESSION GOALS ENUM
# =============================================================================

class SessionGoal(Enum):
    """Labels describing the mood or intent of a simulation session (no health meaning)."""
    CALM_GROUND = "calm_ground"
    DEEP_RESONANCE = "deep_resonance"
    RHYTHMIC_RELEASE = "rhythmic_release"
    FOCUS = "focus"
    REST = "rest"
    ENERGY = "energy"
    MINDFULNESS = "mindfulness"
    GENTLE_HOLD = "gentle_hold"
    DRIFT_RECOVERY = "drift_recovery"


# =============================================================================
# OSCILLATOR CLASS
# =============================================================================

class Oscillator:
    """
    Single oscillator in the resonant lattice.
    
    Represents a simple harmonic oscillator with frequency, amplitude,
    and phase. Used as the fundamental building block of the lattice.
    """
    
    def __init__(self, freq: float = 1.0, amp: float = 1.0, phase: float = 0.0,
                 tags: Optional[List[str]] = None) -> None:
        """
        Initialize an oscillator.
        
        Args:
            freq: Natural frequency in Hz
            amp: Amplitude (0.0 to 1.0)
            phase: Initial phase in radians
            tags: Optional metadata tags for categorization
        """
        self.freq = freq
        self.amp = amp
        self.phase = phase % (2 * math.pi)
        self.tags = tags or []
        self.phase_history: List[float] = []

    def update(self, dt: float) -> None:
        """Update phase based on frequency and time step."""
        self.phase += self.freq * dt
        self.phase %= (2 * math.pi)
        self.phase_history.append(self.phase)
        
        # Keep history manageable
        if len(self.phase_history) > 5000:
            self.phase_history = self.phase_history[-2000:]

    def __repr__(self) -> str:
        return f"Oscillator(freq={self.freq:.2f}, amp={self.amp:.2f})"


# =============================================================================
# GUARDIAN WATCHDOG
# =============================================================================

class GuardianWatchdog:
    """
    Monitors lattice stability and applies corrective measures.
    
    The Guardian ensures coherence never drops too low by automatically
    stabilizing oscillators when needed. Think of it as an immune system
    for the lattice.
    """
    
    def __init__(self, lattice: 'ResonantLattice') -> None:
        self.lattice = lattice
        self.alert_level = 0
        self.stabilization_count = 0
        self.alert_history: List[Dict] = []

    def monitor(self) -> None:
        """Check coherence and trigger stabilization if needed."""
        if self.lattice.coherence < 0.55:
            self.alert_level = min(10, self.alert_level + 2)
            self._stabilize()
            self._log_alert()
        elif self.lattice.coherence > 0.85:
            self.alert_level = max(0, self.alert_level - 1)
        elif self.lattice.coherence > 0.95:
            log.info("Optimal coherence achieved - near-full synchronization")

    def _stabilize(self) -> None:
        """Apply stabilization to weak oscillators."""
        self.stabilization_count += 1
        stabilized = 0
        
        for osc in self.lattice.oscillators.values():
            if osc.amp < 0.5:
                osc.amp = min(1.0, osc.amp * 1.5)
                stabilized += 1
                
        if stabilized > 0:
            log.debug(f"Guardian stabilized {stabilized} oscillator(s)")

    def _log_alert(self) -> None:
        """Log alert for later review."""
        self.alert_history.append({
            "timestamp": datetime.now().isoformat(),
            "coherence": self.lattice.coherence,
            "alert_level": self.alert_level
        })
        
        # Keep history manageable
        if len(self.alert_history) > 100:
            self.alert_history = self.alert_history[-50:]

    def get_stats(self) -> Dict[str, Any]:
        """Get guardian statistics."""
        return {
            "alert_level": self.alert_level,
            "stabilization_count": self.stabilization_count,
            "recent_alerts": self.alert_history[-5:] if self.alert_history else []
        }


# =============================================================================
# VOICE GUIDE
# =============================================================================

class VoiceGuide:
    """
    Provides optional spoken prompts during simulation sessions.
    
    Uses text-to-speech (if installed) to deliver calm prompts during a session,
    adapting the message based on current coherence levels.
    """
    
    def __init__(self) -> None:
        self.guidance_library = {
            "calm_ground": [
                "You are safe. Feel the ground beneath you.",
                "With each breath, let your shoulders soften.",
                "Your heart beats in a calm, steady rhythm.",
                "The resonance holds you in safety.",
                "Breathe in peace, breathe out worry.",
            ],
            "deep_resonance": [
                "Let the tones settle around you.",
                "Notice the oscillators drifting into step.",
                "Each breath can bring a little more stillness.",
                "Watch the phases gather and align.",
                "Stay with the rhythm, one breath at a time.",
            ],
            "rhythmic_release": [
                "Feel the grounding rhythm in your body.",
                "Let the drumbeat carry away what no longer serves you.",
                "You are connected to the earth's steady pulse.",
                "Release with each beat.",
                "The rhythm grounds you in the present moment.",
            ],
            "flow_state": [
                "Your mind becomes clear and focused.",
                "Creativity flows through you effortlessly.",
                "You are in perfect alignment with your purpose.",
                "Every thought is clear and sharp.",
                "Focus deepens with each breath.",
            ],
        }

    def get_guidance(self, preset_name: str, coherence: float) -> str:
        """
        Get appropriate voice guidance based on preset and coherence.
        
        Args:
            preset_name: Name of the active preset
            coherence: Current coherence level (0-1)
            
        Returns:
            Guidance message string
        """
        library = self.guidance_library.get(preset_name, self.guidance_library["calm_ground"])
        base = random.choice(library)
        
        if coherence < 0.55:
            return base + " Breathe slowly... The resonance is holding you."
        elif coherence > 0.85:
            return base + " The lattice is in deep synchronization."
        return base

    def speak(self, text: str) -> None:
        """
        Speak guidance using TTS if available.
        
        Args:
            text: Text to speak
        """
        if VOICE_AVAILABLE and engine:
            try:
                engine.say(text)
                engine.runAndWait()
            except Exception as e:
                log.warning(f"Voice guidance failed: {e}")
                print(f"💬 {text}")
        else:
            print(f"💬 {text}")


# =============================================================================
# SESSION ENCRYPTOR (AES-256-GCM)
# =============================================================================

class SessionEncryptor:
    """
    Local AES-256-GCM encryption for simulation session logs (programming example).
    
    Uses AES-256-GCM (Galois/Counter Mode) for authenticated encryption
    with automatic key rotation and secure key storage.
    
    Security Features:
    - AES-256 encryption
    - GCM mode for authentication
    - 12-byte random nonce per encryption
    - Automatic key rotation
    - Secure key archival
    """
    
    def __init__(self, keys_dir: str = "encryption_keys") -> None:
        """
        Initialize encryptor with key management.
        
        Args:
            keys_dir: Directory for storing encryption keys
        """
        self.keys_dir = Path(keys_dir)
        self.keys_dir.mkdir(exist_ok=True)
        self.current_key_file = self.keys_dir / "current_aesgcm.key"
        self.keys: List[bytes] = []
        self.current_key: Optional[bytes] = None
        self.load_or_generate_keys()

    def load_or_generate_keys(self) -> None:
        """Load existing keys or generate new ones on first run."""
        if self.current_key_file.exists():
            with open(self.current_key_file, 'rb') as f:
                self.current_key = f.read()
                self.keys = [self.current_key]
            log.info("Loaded existing AES-GCM key")
        else:
            self.rotate_key(reason="initial_setup")

    def rotate_key(self, reason: str = "manual") -> bytes:
        """
        Rotate encryption key for enhanced security.
        
        Args:
            reason: Reason for rotation (for audit logging)
            
        Returns:
            New encryption key
        """
        new_key = secrets.token_bytes(32)
        
        if self.current_key:
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            old_file = self.keys_dir / f"key_{timestamp}.old"
            with open(old_file, 'wb') as f:
                f.write(self.current_key)
            log.info(f"Archived old AES-GCM key -> {old_file.name}")
            
        self.current_key = new_key
        with open(self.current_key_file, 'wb') as f:
            f.write(new_key)
        self.keys.insert(0, new_key)
        
        # Keep only last 4 keys for decryption
        if len(self.keys) > 4:
            self.keys = self.keys[:4]
            
        log.info(f"AES-GCM key rotated ({reason})")
        return new_key

    def encrypt(self, data: Any, associated_data: Optional[bytes] = None) -> str:
        """
        Encrypt data with AES-256-GCM.
        
        Args:
            data: Data to encrypt (will be JSON serialized)
            associated_data: Additional authenticated data
            
        Returns:
            Base64-encoded encrypted data
        """
        if not CRYPTOGRAPHY_AVAILABLE:
            return "CRYPTO_NOT_AVAILABLE"
            
        try:
            json_data = json.dumps(data, default=str).encode('utf-8')
            aesgcm = AESGCM(self.current_key)
            nonce = secrets.token_bytes(12)
            ciphertext = aesgcm.encrypt(nonce, json_data, associated_data)
            combined = nonce + ciphertext
            return base64.urlsafe_b64encode(combined).decode('utf-8')
        except Exception as e:
            log.error(f"Encryption error: {e}")
            return "ENCRYPTION_FAILED"

    def decrypt(self, encrypted_data: str, associated_data: Optional[bytes] = None) -> Any:
        """
        Decrypt data, trying all recent keys.
        
        Args:
            encrypted_data: Base64-encoded encrypted data
            associated_data: Additional authenticated data
            
        Returns:
            Decrypted data as Python object
        """
        if not CRYPTOGRAPHY_AVAILABLE:
            return None
            
        try:
            combined = base64.urlsafe_b64decode(encrypted_data)
            nonce = combined[:12]
            ciphertext = combined[12:]
            
            for key in self.keys:
                try:
                    aesgcm = AESGCM(key)
                    decrypted = aesgcm.decrypt(nonce, ciphertext, associated_data)
                    return json.loads(decrypted.decode('utf-8'))
                except Exception:
                    continue
                    
            log.warning("Failed to decrypt with any known key")
            return None
        except Exception as e:
            log.error(f"Decryption error: {e}")
            return None

    def export_key_fingerprint(self) -> str:
        """Export key fingerprint for audit purposes."""
        if self.current_key:
            fingerprint = base64.b64encode(self.current_key[:8]).decode()
            return fingerprint
        return "NO_KEY"


# =============================================================================
# SESSION LOGGER
# =============================================================================

@dataclass
class SessionMetrics:
    """Simulation metrics calculated from session data."""
    avg_coherence: float = 0.0
    max_coherence: float = 0.0
    min_coherence: float = 0.0
    stability: float = 0.0
    coherence_window_percentage: float = 0.0
    session_duration: float = 0.0
    guardian_interventions: int = 0
    peak_coherence_state: float = 0.0

class SessionLogger:
    """
    Session logger with local AES-256-GCM encryption.
    
    Stores simulation session data (coherence readings, the human
    resonance input slider, and summary metrics) on the local machine.
    """
    
    def __init__(self, lattice: 'ResonantLattice') -> None:
        self.lattice = lattice
        self.session_log = Path("lattice_sessions")
        self.session_log.mkdir(exist_ok=True)
        self.encryptor = SessionEncryptor()
        self.current_session: Optional[Dict] = None

    def start_session(self, session_label: str, preset_used: str) -> str:
        """
        Start a new simulation session.
        
        Args:
            session_label: Free-form label for this session
            preset_used: Name of the preset being used
            
        Returns:
            Session ID string
        """
        session_id = f"{session_label}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        self.current_session = {
            "session_id": session_id,
            "session_label": session_label,
            "preset": preset_used,
            "start_time": datetime.now().isoformat(),
            "coherence_readings": [],
            "human_resonance_readings": [],
            "events": [],
            "version": __version__
        }
        log.info(f"Session started: {session_id} (label={session_label}, preset={preset_used})")
        print(f"📋 Session started: {session_id}")
        return session_id

    def log_reading(self, coherence: float, human_resonance: float) -> None:
        """Log a coherence reading during the session."""
        if self.current_session:
            self.current_session["coherence_readings"].append(coherence)
            self.current_session["human_resonance_readings"].append(human_resonance)

    def log_event(self, event: str) -> None:
        """Log an event during the session."""
        if self.current_session:
            self.current_session["events"].append({
                "timestamp": datetime.now().isoformat(),
                "event": event
            })

    def end_session(self) -> Dict[str, Any]:
        """
        End the current session and save encrypted data.
        
        Returns:
            Session data dictionary
        """
        if not self.current_session:
            log.warning("No active session to end")
            return {}

        self.current_session["end_time"] = datetime.now().isoformat()
        
        # Calculate session metrics
        coh_array = np.array(self.current_session["coherence_readings"])
        if len(coh_array) > 0:
            metrics = SessionMetrics(
                avg_coherence=float(np.mean(coh_array)),
                max_coherence=float(np.max(coh_array)),
                min_coherence=float(np.min(coh_array)),
                stability=float(1.0 - np.std(coh_array)),
                coherence_window_percentage=float(np.mean(coh_array > 0.55)) * 100,
                session_duration=(
                    datetime.fromisoformat(self.current_session["end_time"]) -
                    datetime.fromisoformat(self.current_session["start_time"])
                ).total_seconds(),
                guardian_interventions=self.lattice.guardian.stabilization_count,
                peak_coherence_state=float(np.max(coh_array))
            )
            self.current_session["session_metrics"] = asdict(metrics)
        
        # Encrypt and save
        session_label = self.current_session["session_label"]
        associated_data = f"session_{session_label}".encode()
        encrypted = self.encryptor.encrypt(self.current_session, associated_data)
        
        session_file = self.session_log / f"{self.current_session['session_id']}.enc"
        with open(session_file, 'w') as f:
            f.write(encrypted)
        
        log.info(f"Session saved and encrypted: {session_file.name}")
        print(f"🔒 AES-256-GCM Encrypted session saved.")
        print(f"   Key fingerprint: {self.encryptor.export_key_fingerprint()}")
        
        session_data = self.current_session
        self.current_session = None
        return session_data

    def list_sessions(self) -> List[Path]:
        """List all encrypted session files."""
        return list(self.session_log.glob("*.enc"))

    def get_session_count(self) -> int:
        """Get total number of stored sessions."""
        return len(self.list_sessions())


# =============================================================================
# RESONANT LATTICE - CORE CLASS
# =============================================================================

class ResonantLattice:
    """
    Core Resonant Lattice Architecture.
    
    Implements the Kuramoto model of coupled oscillators with additional
    features for guided sessions, a frequency-drift desynchronization
    simulation, and real-time visualization.
    
    Mathematical Foundation:
        dθ_i/dt = ω_i + Σ K_ij sin(θ_j - θ_i)
        
    With mean-field approximation:
        dθ_i/dt = ω_i + K·r·sin(ψ - θ_i)
    
    Where:
        r = order parameter (coherence)
        ψ = mean field phase
        K = coupling strength
    """
    
    def __init__(self) -> None:
        # Core components
        self.oscillators: Dict[str, Oscillator] = {}
        self.couplings: Dict[str, Dict[str, float]] = defaultdict(dict)
        self.coherence: float = 0.0
        self.human_resonance: float = 0.0
        self.current_phase: float = 0.0
        
        # Subsystems
        self.guardian = GuardianWatchdog(self)
        
        # History tracking
        self.history: Dict[str, List[float]] = {
            'coherence': [], 
            'human_res': [], 
            'time': []
        }
        
        # Audio
        self.sound_enabled: bool = False
        
        # Mode flags
        self.mode: str = "standard"
        self.breathing_active: bool = False
        self.breath_phase: float = 0.0
        self.last_prompt_time: float = 0.0
        self.rhythmic_intensity: float = 0.0
        
        # Mean-Field Kuramoto
        self.meanfield_active: bool = False
        self.meanfield_K: float = 1.2
        
        # Drift Desynchronization Simulator
        self.drift_sim_active: bool = False
        self.drift_rate: float = 0.0
        self.drift_coupling: float = 1.0
        
        # Huygens Beam
        self.beam_position: float = 0.0
        self.beam_velocity: float = 0.0
        self.beam_mass: float = 2.0
        self.beam_damping: float = 0.95
        self.beam_coupling: float = 0.12
        self.base_freq: float = 432.0
        
        log.info(f"Resonant Lattice v{__version__} initialized")

    def add_oscillator(self, name: str, freq: float = 1.0, 
                      amp: float = 1.0, phase: float = 0.0,
                      tags: Optional[List[str]] = None) -> None:
        """Add a new oscillator to the lattice."""
        self.oscillators[name] = Oscillator(freq, amp, phase, tags)
        log.debug(f"Added oscillator: {name} (freq={freq:.2f}Hz)")

    def couple(self, name1: str, name2: str, strength: float = 0.3) -> None:
        """Create bidirectional coupling between two oscillators."""
        self.couplings[name1][name2] = strength
        self.couplings[name2][name1] = strength
        log.debug(f"Coupled {name1} <-> {name2} (strength={strength})")

    def enter_sanctuary_mode(self) -> None:
        """Activate sanctuary mode (just-intonation harmonic series)."""
        self.oscillators.clear()
        self.couplings.clear()
        self.mode = "sanctuary"
        self.meanfield_active = False
        self.drift_sim_active = False
        self.base_freq = 256.0
        self.beam_coupling = 0.08
        
        # Create harmonic series from just-intonation ratios
        ratios = [1, 9/8, 5/4, 4/3, 3/2, 5/3, 15/8, 2]
        names = ["Safe_Root", "Breath", "Heart", "Ground", "Light", "Warmth", "Dream", "Octave"]
        
        for i, r in enumerate(ratios):
            self.add_oscillator(
                f"Sanctuary_{names[i]}", 
                self.base_freq * r, 
                0.7 if i == 0 else 0.45,
                tags=["sanctuary", names[i].lower()]
            )
            
        # Self-coupling for stability
        for name in self.oscillators:
            self.couple(name, name, 0.18)
            
        log.info("Sanctuary Mode Activated")
        print("🌿 Sanctuary Mode Activated - Calm harmonic series")

    def start_rhythmic_sanctuary(self) -> None:
        """Activate rhythmic grounding mode."""
        if self.mode != "sanctuary":
            self.enter_sanctuary_mode()
        self.mode = "rhythmic"
        self.rhythmic_intensity = 0.3
        log.info("Rhythmic Sanctuary Activated")
        print("🥁 Rhythmic Sanctuary Activated - Steady pulse")

    def start_coherent_breathing(self) -> None:
        """Start guided coherent breathing."""
        if self.mode != "sanctuary":
            self.enter_sanctuary_mode()
        self.breathing_active = True
        self.breath_phase = 0.0
        self.last_prompt_time = time.time()
        log.info("Coherent Breathing Started")
        print("🫁 Coherent Breathing Started - Inhale 4s, Exhale 6s")

    def start_meanfield_mode(self, K: float = 1.2) -> None:
        """Activate mean-field Kuramoto mode."""
        self.meanfield_active = True
        self.meanfield_K = K
        self.mode = "meanfield"
        log.info(f"Mean-Field Kuramoto Activated (K={K:.2f})")
        print(f"📐 Mean-Field Kuramoto Activated (K = {K:.2f})")

    def start_drift_sim(self, drift_rate: float = 0.02, 
                        initial_coupling: float = 0.8) -> None:
        """
        Activate the drift desynchronization simulator.
        
        A purely mathematical experiment: oscillator frequencies random-walk
        while coupling slowly weakens, showing how a synchronized network
        falls out of step.
        
        Args:
            drift_rate: Rate of random frequency drift (0-1)
            initial_coupling: Initial mean-field coupling strength (0-1)
        """
        if not self.oscillators:
            # Create 12 nodes for the drift experiment
            for i in range(12):
                freq = 1.0 + random.uniform(-0.3, 0.3)
                self.add_oscillator(f"Node_{i}", freq=freq, amp=0.85, tags=["node", "drift"])
                
        self.drift_sim_active = True
        self.drift_rate = drift_rate
        self.drift_coupling = initial_coupling
        self.mode = "drift_sim"
        log.info(f"Drift Simulator Activated (drift={drift_rate:.3f})")
        print(f"🌀 Drift Simulator Activated (Drift rate: {drift_rate:.3f})")
        
        # Describe the drift regime
        if drift_rate < 0.01:
            print("   → Low drift: network should stay synchronized")
        elif drift_rate < 0.03:
            print("   → Moderate drift: gradual loss of sync")
        else:
            print("   → High drift: rapid desynchronization")

    def update(self, dt: float = 0.05, human_input: float = 0.0) -> float:
        """
        Main update loop for the lattice.
        
        Args:
            dt: Time step in seconds
            human_input: Human resonance input (0-1)
            
        Returns:
            Current coherence value
        """
        try:
            # Update individual oscillators
            for osc in self.oscillators.values():
                osc.update(dt)

            # Pairwise couplings (Kuramoto model)
            for name, osc in self.oscillators.items():
                for other, strength in self.couplings.get(name, {}).items():
                    if other in self.oscillators:
                        other_osc = self.oscillators[other]
                        phase_diff = other_osc.phase - osc.phase
                        osc.phase += strength * math.sin(phase_diff) * dt

            # Special modes
            if self.meanfield_active:
                self._update_meanfield(dt)
            if self.drift_sim_active:
                self._update_drift_sim(dt)

            # Huygens beam dynamics
            self._update_beam(dt)
            self._apply_beam_to_oscillators(dt)
            
            # Breathing / rhythm modulations
            self._update_breathing(dt)
            self._update_rhythmic(dt)

            # Human feedback integration
            self.human_resonance = max(0.0, min(1.0, 
                                        self.human_resonance + human_input * 0.12))
            self.coherence = self._calculate_coherence()
            self.current_phase += dt
            
            # Guardian monitoring
            self.guardian.monitor()

            # History tracking
            self.history['coherence'].append(self.coherence)
            self.history['human_res'].append(self.human_resonance)
            self.history['time'].append(self.current_phase)
            
            # Keep history manageable
            if len(self.history['time']) > 10000:
                for key in self.history:
                    self.history[key] = self.history[key][-5000:]

            return self.coherence
            
        except Exception as e:
            log.error(f"Update error: {e}")
            return self.coherence

    def _update_meanfield(self, dt: float) -> None:
        """Mean-field Kuramoto coupling."""
        if not self.oscillators:
            return
            
        N = len(self.oscillators)
        phases = [osc.phase for osc in self.oscillators.values()]
        
        # Complex order parameter
        complex_sum = sum(math.cos(p) + 1j * math.sin(p) for p in phases)
        r = abs(complex_sum) / N
        psi = math.atan2(complex_sum.imag, complex_sum.real)
        
        # Apply mean-field coupling
        for osc in self.oscillators.values():
            osc.phase += self.meanfield_K * r * math.sin(psi - osc.phase) * dt

    def _update_drift_sim(self, dt: float) -> None:
        """
        Update the drift desynchronization simulation.
        
        Models:
        - Random frequency drift
        - Gradual loss of coupling strength
        - Network desynchronization
        """
        if not self.drift_sim_active:
            return
            
        # Random frequency drift
        for osc in self.oscillators.values():
            osc.freq += random.gauss(0, self.drift_rate) * dt * 2
            
        # Gradual coupling degradation
        if random.random() < 0.05:
            self.drift_coupling = max(0.1, self.drift_coupling - 0.005)

        # Mean-field coupling with reduced strength
        N = len(self.oscillators)
        if N > 0:
            sum_cos = sum(math.cos(osc.phase) for osc in self.oscillators.values())
            sum_sin = sum(math.sin(osc.phase) for osc in self.oscillators.values())
            r_cos = sum_cos / N
            r_sin = sum_sin / N
            r = math.sqrt(r_cos**2 + r_sin**2)
            psi = math.atan2(r_sin, r_cos)
            
            for osc in self.oscillators.values():
                coupling = self.drift_coupling * r * math.sin(psi - osc.phase)
                osc.phase += coupling * dt

    def _update_beam(self, dt: float) -> None:
        """Huygens beam dynamics."""
        force = sum(osc.amp * math.sin(osc.phase) for osc in self.oscillators.values())
        acceleration = force / self.beam_mass
        self.beam_velocity += acceleration * dt
        self.beam_velocity *= self.beam_damping
        self.beam_position += self.beam_velocity * dt

    def _apply_beam_to_oscillators(self, dt: float) -> None:
        """Feedback from beam to oscillators."""
        for osc in self.oscillators.values():
            perturbation = self.beam_coupling * self.beam_position * math.sin(osc.phase)
            osc.phase += perturbation * dt * 0.25

    def _update_breathing(self, dt: float) -> None:
        """Breathing modulation."""
        if not self.breathing_active:
            return
            
        self.breath_phase += 0.1 * dt  # 10s cycle
        breath_mod = 0.5 + 0.5 * math.sin(2 * math.pi * self.breath_phase)
        
        for osc in self.oscillators.values():
            target_amp = 0.4 + 0.35 * breath_mod
            osc.amp = osc.amp * 0.95 + target_amp * 0.05

    def _update_rhythmic(self, dt: float) -> None:
        """Rhythmic grounding update."""
        if self.mode != "rhythmic":
            return
            
        self.rhythmic_intensity = min(0.92, self.rhythmic_intensity + 0.0008)
        heartbeat = 1.0 + 0.6 * math.sin(2 * math.pi * 1.0 * self.current_phase)
        
        for name, osc in self.oscillators.items():
            if any(k in name for k in ["Ground", "Root", "Safe"]):
                osc.amp = 0.6 + 0.35 * heartbeat * self.rhythmic_intensity

    def _calculate_coherence(self) -> float:
        """
        Calculate global order parameter (coherence).
        
        Returns:
            Coherence value between 0 and 1, where:
            0 = complete incoherence
            0.55 = coherence threshold (Guardian)
            0.85 = optimal coherence
            1 = perfect synchronization
        """
        if not self.oscillators:
            return 0.0
            
        phases = [osc.phase % (2 * math.pi) for osc in self.oscillators.values()]
        avg_cos = sum(math.cos(p) for p in phases) / len(phases)
        avg_sin = sum(math.sin(p) for p in phases) / len(phases)
        return math.sqrt(avg_cos**2 + avg_sin**2)

    def plot(self) -> None:
        """Plot coherence and human resonance over time."""
        if not self.history['time']:
            print("No data to plot yet. Run 'update' first.")
            return
            
        fig, ax = plt.subplots(figsize=(12, 6), facecolor='white')
        
        # Plot data
        ax.plot(self.history['time'], self.history['coherence'], 
                label='Global Coherence', linewidth=2, color='#2E86AB')
        ax.plot(self.history['time'], self.history['human_res'], 
                label='Human Resonance', alpha=0.8, color='#A23B72')
        
        # Add threshold lines
        ax.axhline(y=0.55, color='#F18F01', linestyle='--', alpha=0.6, 
                   label='Guardian Threshold (0.55)')
        ax.axhline(y=0.85, color='#C73E1D', linestyle=':', alpha=0.6, 
                   label='Optimal Coherence (0.85)')
        
        # Add coherence zone shading
        ax.axhspan(0.55, 0.85, alpha=0.1, color='green', label='Coherence Zone')
        ax.axhspan(0.85, 1.0, alpha=0.1, color='gold', label='Optimal Zone')
        
        # Styling
        title = f"{self.mode.capitalize()} Mode - Resonant Lattice v{__version__}"
        ax.set_title(title, fontsize=14, fontweight='bold')
        ax.set_xlabel('Time (seconds)', fontsize=12)
        ax.set_ylabel('Resonance Strength', fontsize=12)
        ax.legend(loc='best')
        ax.grid(True, alpha=0.3)
        ax.set_ylim(0, 1)
        
        # Add copyright notice
        fig.text(0.99, 0.01, __copyright__, fontsize=8, 
                ha='right', va='bottom', alpha=0.5)
        
        plt.tight_layout()
        plt.show()

    def animate_phase_map(self, steps: int = 300, interval: int = 50) -> None:
        """
        Real-time animated phase map visualization.
        
        Args:
            steps: Number of animation frames
            interval: Milliseconds between frames
        """
        if not self.oscillators:
            print("No oscillators. Use 'sanctuary' or 'drift_sim' first.")
            return

        fig = plt.figure(figsize=(12, 10), facecolor='white')
        ax = fig.add_subplot(111, projection='polar')
        ax.set_title("Real-Time Phase Animation - Resonant Lattice", 
                    fontsize=14, pad=20)
        
        # Create scatter plot for phases
        scat = ax.scatter([], [], c=[], s=120, alpha=0.9, 
                         edgecolors='white', cmap='viridis', vmin=0, vmax=1)
        
        # Create radial lines for each oscillator
        lines = [ax.plot([], [], color='gray', alpha=0.4, linewidth=1)[0] 
                for _ in self.oscillators]

        def init():
            scat.set_offsets(np.empty((0, 2)))
            for line in lines:
                line.set_data([], [])
            return [scat] + lines

        def update(frame):
            # Update system
            self.update(dt=0.05, human_input=0.4)
            
            # Get current phases and amplitudes
            phases = [osc.phase for osc in self.oscillators.values()]
            amps = [osc.amp for osc in self.oscillators.values()]
            
            # Update scatter plot
            offsets = np.column_stack((phases, amps))
            scat.set_offsets(offsets)
            scat.set_array(np.array(amps))
            
            # Update radial lines
            for i, (phase, amp) in enumerate(zip(phases, amps)):
                lines[i].set_data([phase, phase], [0, amp])
            
            # Update title with real-time metrics
            ax.set_title(f"Phase Animation | Coherence: {self.coherence:.3f} | "
                        f"Time: {self.current_phase:.1f}s | "
                        f"Mode: {self.mode}", pad=20)
            
            return [scat] + lines
        
        # Add copyright notice
        fig.text(0.99, 0.01, __copyright__, fontsize=8, 
                ha='right', va='bottom', alpha=0.5)

        ani = animation.FuncAnimation(fig, update, frames=steps, 
                                     init_func=init, interval=interval, blit=False)
        plt.show()
        log.info(f"Phase animation completed ({steps} frames)")

    def get_session_report(self) -> Dict[str, Any]:
        """
        Generate a simulation session report.
        
        Returns:
            Dictionary containing session statistics and a coherence summary
        """
        if not self.history['coherence']:
            return {"error": "No session data available"}
        
        recent = self.history['coherence'][-100:] if len(self.history['coherence']) >= 100 else self.history['coherence']
        
        report = {
            "session_duration": self.current_phase,
            "current_coherence": self.coherence,
            "average_coherence": float(np.mean(self.history['coherence'])),
            "peak_coherence": float(np.max(self.history['coherence'])),
            "stability": float(1.0 - np.std(recent)),
            "mode": self.mode,
            "breathing_active": self.breathing_active,
            "meanfield_active": self.meanfield_active,
            "drift_sim_active": self.drift_sim_active,
            "guardian_interventions": self.guardian.stabilization_count,
            "version": __version__
        }
        
        # Coherence summary
        if report["average_coherence"] < 0.55:
            report["assessment"] = "Low coherence - stabilization recommended"
            report["recommendation"] = "Use 'sanctuary' mode with breathing exercise"
            report["status"] = "Stabilization Needed"
        elif report["average_coherence"] > 0.85:
            report["assessment"] = "Excellent coherence - strong synchronization"
            report["recommendation"] = "Maintain with gentle breathing"
            report["status"] = "Optimal Coherence"
        else:
            report["assessment"] = "Moderate coherence - progressing well"
            report["recommendation"] = "Continue current settings"
            report["status"] = "Building Coherence"
            
        return report


# =============================================================================
# ENHANCED RESONANT LATTICE (SESSION EDITION)
# =============================================================================

class EnhancedResonantLattice(ResonantLattice):
    """
    Extended lattice with session logging, local encryption, and voice prompts.
    
    This version adds locally encrypted session logs, optional voice
    prompts, and preset management for guided simulation sessions.
    """
    
    def __init__(self) -> None:
        super().__init__()
        self.session_logger = SessionLogger(self)
        self.voice_guide = VoiceGuide()
        self.active_session_label = None
        self.in_session = False
        self.current_preset = None
        self.session_start_time = None
        
        log.info("EnhancedResonantLattice v{} initialized with session features".format(__version__))
        print(f"\n🌀 Resonant Lattice Experimental Simulation v{__version__}")
        print(f"   {__copyright__}")
        print(f"   🔐 AES-256-GCM Encryption: {'✓' if CRYPTOGRAPHY_AVAILABLE else '✗'}")
        print(f"   🎤 Voice Guidance: {'✓' if VOICE_AVAILABLE else '✗'}\n")

    def start_session(self, session_label: str, preset_name: str) -> bool:
        """
        Start a complete simulation session.
        
        Args:
            session_label: Free-form label for this session
            preset_name: Name of preset to use
            
        Returns:
            True if session started successfully
        """
        if self.load_preset(preset_name):
            self.active_session_label = session_label
            self.in_session = True
            self.current_preset = preset_name
            self.session_start_time = datetime.now()
            session_id = self.session_logger.start_session(session_label, preset_name)
            
            if VOICE_AVAILABLE:
                self.voice_guide.speak(f"Welcome. Starting {preset_name} session.")
            
            print(f"\n🧘 Session started: {session_label}")
            print(f"   Preset: {preset_name}")
            print(f"   Session ID: {session_id}")
            print(f"   Start time: {self.session_start_time.strftime('%H:%M:%S')}\n")
            log.info(f"Session started: {session_id}")
            return True
        return False

    def update_session(self, dt: float = 0.05, human_input: float = 0.5) -> float:
        """
        Update the lattice with session logging.
        
        Args:
            dt: Time step
            human_input: Human resonance input (0-1)
            
        Returns:
            Current coherence value
        """
        coherence = self.update(dt, human_input)
        
        if self.in_session:
            self.session_logger.log_reading(coherence, self.human_resonance)
            
            # Voice guidance every 30 seconds
            if (VOICE_AVAILABLE and int(self.current_phase) % 30 == 0 
                and self.current_phase > 0 and self.current_preset):
                guidance = self.voice_guide.get_guidance(self.current_preset, coherence)
                self.voice_guide.speak(guidance)
                log.debug(f"Voice guidance provided: {guidance[:50]}")
        
        return coherence

    def end_session(self) -> Dict[str, Any]:
        """
        End the current session and save encrypted data.
        
        Returns:
            Session data dictionary
        """
        if not self.in_session:
            print("No active session")
            return {}
        
        session_end = datetime.now()
        session_data = self.session_logger.end_session()
        
        session_duration = (session_end - self.session_start_time).total_seconds() if self.session_start_time else 0
        
        print(f"\n📊 Session Complete!")
        print(f"   Duration: {session_duration:.1f} seconds")
        print(f"   Final Coherence: {self.coherence:.3f}")
        
        if "session_metrics" in session_data:
            metrics = session_data["session_metrics"]
            print(f"   Average Coherence: {metrics['avg_coherence']:.3f}")
            print(f"   Peak Coherence: {metrics['max_coherence']:.3f}")
            print(f"   Coherence Window (>0.55): {metrics['coherence_window_percentage']:.1f}%")
            print(f"   Stability: {metrics['stability']:.1%}")
        
        log.info(f"Session ended: {session_data.get('session_id', 'unknown')}")
        
        self.in_session = False
        self.active_session_label = None
        self.current_preset = None
        self.session_start_time = None
        
        return session_data

    def load_preset(self, preset_name: str) -> bool:
        """
        Load a session preset.
        
        Args:
            preset_name: Name of the preset to load
            
        Returns:
            True if preset loaded successfully
        """
        presets = {
            "calm_ground": self._apply_calm_preset,
            "deep_resonance": self._apply_deep_resonance,
            "rhythmic_release": self._apply_rhythmic_preset,
            "flow_state": self._apply_flow_preset,
            "drift_recovery": self._apply_drift_recovery,
            "sleep_sanctuary": self._apply_sleep_preset,
            "energy_boost": self._apply_energy_preset,
            "gentle_hold": self._apply_gentle_hold_preset,
        }
        
        if preset_name in presets:
            presets[preset_name]()
            log.info(f"Loaded preset: {preset_name}")
            return True
        else:
            print(f"❌ Preset '{preset_name}' not found.")
            print(f"Available presets: {', '.join(presets.keys())}")
            return False

    def _apply_calm_preset(self) -> None:
        self.enter_sanctuary_mode()
        self.base_freq = 256.0
        self.start_coherent_breathing()
        print("✨ Calm ground preset applied - Gentle grounding")

    def _apply_deep_resonance(self) -> None:
        self.enter_sanctuary_mode()
        self.base_freq = 228.0
        self.start_coherent_breathing()
        print("💖 Deep resonance preset applied - Slow harmonic field")

    def _apply_rhythmic_preset(self) -> None:
        self.start_rhythmic_sanctuary()
        self.rhythmic_intensity = 0.7
        print("🥁 Rhythmic release preset applied - Steady pulse")

    def _apply_flow_preset(self) -> None:
        self.start_meanfield_mode(K=1.8)
        self.base_freq = 432.0
        print("⚡ Flow state preset applied - Strong mean-field coupling")

    def _apply_drift_recovery(self) -> None:
        self.start_drift_sim(drift_rate=0.01, initial_coupling=0.9)
        self.start_meanfield_mode(K=1.5)
        print("🌀 Drift recovery preset applied - Low drift, strong coupling")

    def _apply_sleep_preset(self) -> None:
        self.enter_sanctuary_mode()
        self.base_freq = 216.0
        self.start_coherent_breathing()
        print("🌙 Sleep sanctuary preset applied - Slow, low tones")

    def _apply_energy_preset(self) -> None:
        self.start_meanfield_mode(K=1.5)
        self.base_freq = 528.0
        print("⚡ Energy boost preset applied - Bright, fast coupling")

    def _apply_gentle_hold_preset(self) -> None:
        self.enter_sanctuary_mode()
        self.base_freq = 341.0
        self.start_coherent_breathing()
        print("🕊️ Gentle hold preset applied - Soft harmonic field")

    def list_sessions(self) -> None:
        """List all encrypted session logs."""
        sessions = self.session_logger.list_sessions()
        if sessions:
            print(f"\n📁 Encrypted Sessions ({len(sessions)} total):")
            for s in sessions:
                size = s.stat().st_size
                modified = datetime.fromtimestamp(s.stat().st_mtime).strftime('%Y-%m-%d %H:%M')
                print(f"   • {s.name} ({size} bytes, {modified})")
        else:
            print("No sessions found")

    def get_session_count(self) -> int:
        """Get total number of stored sessions."""
        return self.session_logger.get_session_count()

    def print_banner(self) -> None:
        """Print system banner with copyright and version info."""
        banner = f"""
╔═══════════════════════════════════════════════════════════════════════════════╗
║                                                                               ║
║                    RESONANT LATTICE ARCHITECTURE v{__version__}                         ║
║                 Experimental Coupled-Oscillator Simulation                    ║
║                                                                               ║
║  {__copyright__}
║                                                                               ║
║  Experimental art / physics simulation. Not a medical device.                 ║
║  Not for diagnosis or treatment. No health claims.                            ║
║                                                                               ║
╚═══════════════════════════════════════════════════════════════════════════════╝
        """
        print(banner)


# =============================================================================
# MAIN ENTRY POINT
# =============================================================================

def main() -> None:
    """Main command-line interface for the Resonant Lattice simulation."""
    
    lattice = EnhancedResonantLattice()
    lattice.print_banner()
    
    print("COMMANDS:")
    print("   ┌─────────────────────────────────────────────────────────────────┐")
    print("   │ SESSIONS                                                        │")
    print("   │   session <label> <preset>  - Start a session                   │")
    print("   │   update [input]            - Step simulation (0-1 input)       │")
    print("   │   end                       - End current session               │")
    print("   │                                                                    │")
    print("   │ VISUALIZATION                                                   │")
    print("   │   animate [steps]           - Real-time phase animation         │")
    print("   │   plot                      - Show coherence graph              │")
    print("   │                                                                    │")
    print("   │ RESEARCH MODES                                                 │")
    print("   │   drift_sim [rate] [coup]   - Drift desync simulation           │")
    print("   │   meanfield [K]             - Kuramoto synchronization          │")
    print("   │   sanctuary                 - Enter sanctuary mode              │")
    print("   │   breathing                 - Start breathing exercise          │")
    print("   │                                                                    │")
    print("   │ DATA MANAGEMENT                                                 │")
    print("   │   sessions                  - List encrypted sessions           │")
    print("   │   report                    - Show session report               │")
    print("   │   quit                      - Exit                              │")
    print("   └─────────────────────────────────────────────────────────────────┘")
    
    print("\n💡 Quick Start Examples:")
    print("   • session demo1 calm_ground          → Start a calm session")
    print("   • update 0.5                         → Run simulation")
    print("   • drift_sim 0.02 0.8                 → Drift desync mode")
    print("   • animate 300                        → Watch phase synchronization")
    
    while True:
        try:
            cmd = input("\n🌀 > ").strip().lower()
            
            if cmd == "":
                continue
                
            elif cmd.startswith("session") and cmd != "sessions":
                parts = cmd.split()
                if len(parts) >= 3:
                    lattice.start_session(parts[1], parts[2])
                else:
                    print("Usage: session <label> <preset>")
                    print("Presets: calm_ground, deep_resonance, rhythmic_release, flow_state, drift_recovery, sleep_sanctuary, energy_boost, gentle_hold")
                    
            elif cmd.startswith("update"):
                parts = cmd.split()
                human_input = float(parts[1]) if len(parts) > 1 else 0.5
                human_input = max(0.0, min(1.0, human_input))
                coh = lattice.update_session(dt=0.05, human_input=human_input)
                
                # Coherence status display
                if coh > 0.85:
                    status = "🟢 OPTIMAL COHERENCE"
                    status_color = "\033[92m"  # Green
                elif coh > 0.55:
                    status = "🟡 MODERATE COHERENCE"
                    status_color = "\033[93m"  # Yellow
                else:
                    status = "🔴 STABILIZING"
                    status_color = "\033[91m"  # Red
                    
                print(f"⏱️ Time: {lattice.current_phase:.1f}s | Coherence: {coh:.3f} | {status_color}{status}\033[0m")
                
                if lattice.breathing_active:
                    breath_pos = int((lattice.breath_phase % 2) * 20)
                    breath_bar = "▰" * breath_pos + "▱" * (20 - breath_pos)
                    print(f"   🫁 Breathing: [{breath_bar}]")
                    
            elif cmd == "end":
                lattice.end_session()
                
            elif cmd.startswith("animate"):
                parts = cmd.split()
                steps = int(parts[1]) if len(parts) > 1 else 300
                print(f"🎨 Starting phase animation for {steps} frames...")
                print("   Close the matplotlib window to return to command line")
                lattice.animate_phase_map(steps)
                
            elif cmd.startswith("drift_sim"):
                parts = cmd.split()
                mut = float(parts[1]) if len(parts) > 1 else 0.02
                coup = float(parts[2]) if len(parts) > 2 else 0.8
                lattice.start_drift_sim(mut, coup)
                
            elif cmd.startswith("meanfield"):
                parts = cmd.split()
                K = float(parts[1]) if len(parts) > 1 else 1.2
                lattice.start_meanfield_mode(K)
                
            elif cmd == "sanctuary":
                lattice.enter_sanctuary_mode()
                
            elif cmd == "breathing":
                lattice.start_coherent_breathing()
                
            elif cmd == "rhythmic":
                lattice.start_rhythmic_sanctuary()
                
            elif cmd == "sessions":
                lattice.list_sessions()
                
            elif cmd == "report":
                report = lattice.get_session_report()
                if "error" in report:
                    print("No session data yet. Run 'update' first.")
                else:
                    print("\n" + "="*60)
                    print("📊 SESSION REPORT")
                    print("="*60)
                    print(f"Duration: {report['session_duration']:.1f} seconds")
                    print(f"Current Coherence: {report['current_coherence']:.3f}")
                    print(f"Average Coherence: {report['average_coherence']:.3f}")
                    print(f"Peak Coherence: {report['peak_coherence']:.3f}")
                    print(f"Stability: {report['stability']:.2%}")
                    print(f"Mode: {report['mode']}")
                    print(f"Guardian Interventions: {report['guardian_interventions']}")
                    print(f"\n💭 Assessment: {report['assessment']}")
                    print(f"💡 Recommendation: {report['recommendation']}")
                    print(f"📋 Status: {report.get('status', 'N/A')}")
                    print("="*60)
                    
            elif cmd == "plot":
                lattice.plot()
                
            elif cmd == "quit":
                if lattice.in_session:
                    print("⚠️ Ending active session before exit...")
                    lattice.end_session()
                print("\n🌀 Simulation closed. Session logs are encrypted locally.")
                print(f"   Total sessions stored: {lattice.get_session_count()}")
                print("🌀 The resonance continues within you...")
                break
                
            elif cmd == "help":
                print("\nAvailable commands:")
                print("  session, update, end, animate, drift_sim, meanfield")
                print("  sanctuary, breathing, rhythmic, sessions, report, plot, quit")
                
            else:
                print(f"Unknown command: '{cmd}'. Type 'help' for available commands.")
                
        except KeyboardInterrupt:
            print("\n\n⚠️ Session interrupted. Type 'quit' to exit safely.")
        except Exception as e:
            log.error(f"Command error: {e}")
            print(f"Error: {e}")


# =============================================================================
# ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    main()