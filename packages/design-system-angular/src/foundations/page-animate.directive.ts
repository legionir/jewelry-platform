import { Directive, ElementRef, inject } from '@angular/core';
import type { OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';

/**
 * jipPageAnimate — replay the page-enter effect on route change.
 *
 * Add to the routed-outlet wrapper (e.g. .shell-outlet). On init and on
 * every NavigationEnd the jip-page-enter animation (foundations/animations)
 * replays. Router is optional so the directive also works standalone.
 * No rxjs import: router.events.subscribe needs no operators.
 */
@Directive({
  selector: '[jipPageAnimate]',
  standalone: true,
})
export class PageAnimateDirective implements OnInit, OnDestroy {
  private readonly host = inject(ElementRef);
  private readonly router = inject(Router, { optional: true });
  private sub: { unsubscribe(): void } | null = null;

  ngOnInit(): void {
    this.play();
    if (this.router) {
      this.sub = this.router.events.subscribe((e) => {
        if (e instanceof NavigationEnd) {
          this.play();
        }
      });
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.sub = null;
  }

  private play(): void {
    const el = this.host.nativeElement as HTMLElement;
    if (typeof requestAnimationFrame === 'undefined') {
      return;
    }
    el.classList.remove('jip-page-enter');
    void el.offsetWidth;
    requestAnimationFrame(() => el.classList.add('jip-page-enter'));
  }
}
