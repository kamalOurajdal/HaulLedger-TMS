import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WorkspaceService } from './workspace.service';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
import { AuthStore } from '../auth/auth-store';
import { PerDiemRepository } from '../../data-access/http/per-diem.repository';
import { PerDiemStore } from '../../features/per-diems/per-diem.store';
import { SettlementForm } from '../../features/settlements/settlement-form';
import { ActionsService } from './actions.service';
// Domain transitions now live in the API integration suite. These tests cover the
// frontend boundary: source IDs, decimal payloads, errors, and server previews.
describe('connected frontend workflows',()=>{
  let data: WorkspaceService;
  let repo: {view:ReturnType<typeof vi.fn>;all:ReturnType<typeof vi.fn>;command:ReturnType<typeof vi.fn>;read:ReturnType<typeof vi.fn>;financials:ReturnType<typeof signal<Record<string,unknown>>>;dashboard:ReturnType<typeof signal<Record<string,unknown>>>};
  beforeEach(()=>{
    repo={view:vi.fn(()=>[]),all:vi.fn(()=>[]),command:vi.fn().mockResolvedValue({id:'saved'}),read:vi.fn(),financials:signal({}),dashboard:signal({})};
    TestBed.configureTestingModule({providers:[{provide:WorkspaceRepository,useValue:repo},{provide:AuthStore,useValue:{company:signal({id:'company-1'}),user:signal({role:'OWNER'})}},{provide:ActionsService,useValue:{finish:vi.fn(),dirtyCheck:()=>false}}]});
    data=TestBed.inject(WorkspaceService);
  });
  it('awaits server-created load identities and sends decimal rates',async()=>{
    repo.command.mockResolvedValue({id:'load-1',loadNumber:'L-201',rate:'2500.00'});
    const load=await data.createLoad({customerId:'customer-1',rate:2500,equipmentRequired:'Dry Van'},[{type:'PICKUP',city:'Chicago',state:'IL'},{type:'DELIVERY',city:'Detroit',state:'MI'}]);
    expect(load.id).toBe('load-1'); expect(load.rate).toBe(2500); expect(repo.command).toHaveBeenCalledWith('POST','loads',expect.objectContaining({rate:'2500.00',customerId:'customer-1'}));
  });
  it('sends trip transitions and propagates server validation errors',async()=>{
    await data.setTripStatus('trip-1','COMPLETED'); expect(repo.command).toHaveBeenCalledWith('PATCH','trips/trip-1',{status:'COMPLETED'});
    repo.command.mockRejectedValueOnce(new Error('Trip is closed')); await expect(data.setTripStatus('trip-1','IN_PROGRESS')).rejects.toThrow('Trip is closed');
  });
  it('dispatches and reorders through explicit backend workflows',async()=>{
    await data.dispatchLoadToTrip('load-1','trip-1'); expect(repo.command).toHaveBeenCalledWith('POST','loads/load-1/dispatch',{tripId:'trip-1'});
    await data.reorderTripStops('trip-1',['stop-2','stop-1']); expect(repo.command).toHaveBeenLastCalledWith('PATCH','trips/trip-1/stops/reorder',{stopIds:['stop-2','stop-1']});
  });
  it('uses the server settlement preview and retains per diem source IDs',async()=>{
    const lines=[{type:'PER_DIEM',perDiemId:'per-diem-1',description:'Oct 20 · T-208',amount:'60'}]; repo.read.mockResolvedValue({lines});
    await data.createPreparedSettlement('driver-1','2026-10-20','2026-10-23'); expect(repo.command).toHaveBeenCalledWith('POST','settlements',expect.objectContaining({driverId:'driver-1',lines}));
  });
  it('keeps settlement preview failures visible and does not create a partial settlement',async()=>{
    repo.read.mockRejectedValue(new Error('Unable to preview')); await expect(data.createPreparedSettlement('driver-1','2026-10-20','2026-10-23')).rejects.toThrow('Unable to preview'); expect(repo.command).not.toHaveBeenCalled();
  });
  it('records invoice payments with decimal amounts and propagates rejection',async()=>{
    await data.recordPayment('invoice-1',1000,'ACH'); expect(repo.command).toHaveBeenCalledWith('POST','invoices/invoice-1/payments',expect.objectContaining({amount:'1000.00',method:'ACH'}));
    repo.command.mockRejectedValueOnce(new Error('Payment exceeds balance')); await expect(data.recordPayment('invoice-1',1501)).rejects.toThrow('Payment exceeds balance');
  });
  it('settles only through the settlement endpoints',async()=>{
    await data.approveSettlement('settlement-1'); expect(repo.command).toHaveBeenCalledWith('POST','settlements/settlement-1/approve',{});
    await data.paySettlement('settlement-1'); expect(repo.command).toHaveBeenLastCalledWith('POST','settlements/settlement-1/pay',expect.objectContaining({paidDate:expect.any(String)}));
  });
});
