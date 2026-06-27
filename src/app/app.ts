import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize, Observable } from 'rxjs';
import { environment } from '../environments/environment'

type AuthMode = 'login' | 'register';

interface Profile {
  id: string;
  name: string;
  email: string;
  phoneNumber?: string | null;
  bio?: string | null;
  address?: string | null;
  dateOfBirth?: string | null;
  profileImageUrl?: string | null;
  createdAt: string;
  isProfileComplete: boolean;
}

interface MessageResponse {
  message: string;
  profile?: Profile;
}

@Component({
  selector: 'app-root',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  private readonly apiUrl = environment.apiUrl;
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);

  readonly mode = signal<AuthMode>('login');
  readonly loading = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly profile = signal<Profile | null>(null);

  readonly isLoggedIn = computed(() => this.profile() !== null);
  readonly completionLabel = computed(() =>
    this.profile()?.isProfileComplete ? 'Complete' : 'Needs setup'
  );

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]]
  });

  readonly registerForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  readonly profileForm = this.fb.group({
    name: [''],
    email: ['', [Validators.email]],
    phoneNumber: [''],
    bio: [''],
    address: [''],
    dateOfBirth: [''],
    profileImageUrl: ['']
  });

  ngOnInit(): void {
    this.restoreSession();
  }

  setMode(mode: AuthMode): void {
    this.mode.set(mode);
    this.clearStatus();
  }

  register(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    this.request(
      this.http.post<MessageResponse>(
        `${this.apiUrl}/auth/register`,
        this.registerForm.getRawValue(),
        { withCredentials: true }
      )
    ).subscribe({
      next: (response) => {
        this.message.set(response.message);
        this.loginForm.patchValue({
          email: this.registerForm.controls.email.value,
          password: this.registerForm.controls.password.value
        });
        this.mode.set('login');
      },
      error: (error) => this.showError(error)
    });
  }

  login(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.request(
      this.http.post<MessageResponse>(
        `${this.apiUrl}/auth/login`,
        this.loginForm.getRawValue(),
        { withCredentials: true }
      )
    ).subscribe({
      next: (response) => {
        this.message.set(response.message);
        this.loadProfile();
      },
      error: (error) => this.showError(error)
    });
  }

  loadProfile(): void {
    this.request(
      this.http.get<Profile>(`${this.apiUrl}/user/profile`, {
        withCredentials: true
      })
    ).subscribe({
      next: (profile) => this.applyProfile(profile),
      error: (error) => this.showError(error)
    });
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    const payload = this.cleanPayload(this.profileForm.value);

    this.request(
      this.http.post<MessageResponse>(
        `${this.apiUrl}/user/profile/setup`,
        payload,
        { withCredentials: true }
      )
    ).subscribe({
      next: (response) => {
        this.message.set(response.message);
        if (response.profile) {
          this.applyProfile(response.profile);
        } else {
          this.loadProfile();
        }
      },
      error: (error) => this.showError(error)
    });
  }

  logout(): void {
    this.request(
      this.http.post<MessageResponse>(
        `${this.apiUrl}/auth/logout`,
        {},
        { withCredentials: true }
      )
    ).subscribe({
      next: (response) => {
        this.profile.set(null);
        this.profileForm.reset();
        this.message.set(response.message);
      },
      error: (error) => this.showError(error)
    });
  }

  deleteAccount(): void {
    const confirmed = confirm('Delete this account? This cannot be undone.');

    if (!confirmed) {
      return;
    }

    this.request(
      this.http.delete<MessageResponse>(`${this.apiUrl}/user/profile`, {
        withCredentials: true
      })
    ).subscribe({
      next: (response) => {
        this.profile.set(null);
        this.profileForm.reset();
        this.message.set(response.message);
      },
      error: (error) => this.showError(error)
    });
  }

  private request<T>(observable: Observable<T>): Observable<T> {
    this.clearStatus();
    this.loading.set(true);

    return observable.pipe(
      finalize(() => this.loading.set(false))
    );
  }

  private restoreSession(): void {
    this.loading.set(true);

    this.http.get<Profile>(`${this.apiUrl}/user/profile`, {
      withCredentials: true
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (profile) => this.applyProfile(profile),
        error: () => this.profile.set(null)
      });
  }

  private applyProfile(profile: Profile): void {
    this.profile.set(profile);
    this.profileForm.patchValue({
      name: profile.name,
      email: profile.email,
      phoneNumber: profile.phoneNumber ?? '',
      bio: profile.bio ?? '',
      address: profile.address ?? '',
      dateOfBirth: profile.dateOfBirth ?? '',
      profileImageUrl: profile.profileImageUrl ?? ''
    });
  }

  private cleanPayload(value: typeof this.profileForm.value) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, fieldValue]) => fieldValue !== null)
        .map(([key, fieldValue]) => [
          key,
          typeof fieldValue === 'string' ? fieldValue.trim() : fieldValue
        ])
    );
  }

  private showError(error: any): void {
    const message =
      error?.error?.message ??
      error?.message ??
      'Request failed. Check that the API is running.';

    this.error.set(message);
  }

  private clearStatus(): void {
    this.message.set('');
    this.error.set('');
  }
}
