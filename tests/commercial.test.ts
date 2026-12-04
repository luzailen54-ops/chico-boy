import {describe,it,expect} from "vitest";
import {installmentPlan,rdEndDate,readCommercialItems} from "@/modules/commercial/domain";
describe('Plan de apartados',()=>{
 it('ajusta la última cuota sin centavos sobrantes ni intereses',()=>{const plan=installmentPlan(100001,'2030-01-01','300',7,'INSTALLMENTS');expect(plan.schedule.map(s=>s.amount)).toEqual(['300.00','300.00','300.00','100.01']);expect(plan.schedule.map(s=>s.date)).toEqual(['2030-01-01','2030-01-08','2030-01-15','2030-01-22']);});
 it('permite saldo único y plan vacío si el anticipo salda todo',()=>{expect(installmentPlan(5000,'2030-03-01',undefined,7,'TERM').schedule).toEqual([{date:'2030-03-01',amount:'50.00'}]);expect(installmentPlan(0,'2030-03-01',undefined,7,'TERM').schedule).toEqual([]);});
 it('rechaza vencimiento pasado, cuota cero, demasiadas cuotas y fecha inexistente',()=>{expect(()=>installmentPlan(100,'2020-01-01','1',7,'INSTALLMENTS')).toThrow('vencimiento');expect(()=>installmentPlan(100,'2030-01-01','0',7,'INSTALLMENTS')).toThrow('cuota');expect(()=>installmentPlan(10000,'2030-01-01','1',7,'INSTALLMENTS')).toThrow('60 cuotas');expect(()=>rdEndDate('2030-02-30')).toThrow('Fecha');expect(()=>rdEndDate('2030-99-99')).toThrow('Fecha');});
 it('interpreta el último instante del día RD y valida snapshots',()=>{expect(rdEndDate('2030-01-01').toISOString()).toBe('2030-01-02T03:59:59.999Z');expect(()=>readCommercialItems([])).toThrow();});
});
