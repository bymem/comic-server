import {Component, OnInit, ViewChild} from '@angular/core';
import {SomeService} from "../../shared/services/some.service";
import {Data} from "../../models/data";

@Component({
  selector: 'index',
  templateUrl: 'index.component.html',
  styleUrls: ['index.component.scss']
})

export class IndexComponent implements OnInit {
  public  data: Data | null = null;

  constructor(public someService: SomeService) {
  }

  ngOnInit(): void {
    this.someService.getData().subscribe({
      next: (data) => {
        this.data = data;
      },
      error: (error) => {

      }
    })
  }
}
