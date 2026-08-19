import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

@Component({ template: '' })
export class UnknownApplicationPage {
  constructor() { void inject(Router).navigateByUrl('/app/login', { replaceUrl: true }); }
}
