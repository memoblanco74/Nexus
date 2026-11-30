export const dataScope = (systemKey: string | undefined, ar: boolean): string => {
  if (systemKey === 'nursery') return ar ? 'الأطفال، الحضور، الاشتراكات والمدفوعات، المصروفات والمرتبات، المحادثات' : 'children, attendance, subscriptions and payments, expenses and payroll, chats';
  if (systemKey === 'supermarket') return ar ? 'العملاء، الطلبات، الفواتير، المخزون' : 'customers, orders, invoices, stock';
  return ar ? 'المرضى، الحجوزات، الفواتير، المخزون' : 'patients, bookings, invoices, inventory';
};

export const alertsHint = (systemKey: string | undefined, ar: boolean): string => {
  if (systemKey === 'nursery') return ar ? 'طفل جديد، دفعة جديدة، موعد تطعيم، وتصلك على الجهاز عندما يكون التطبيق في الخلفية' : 'New child, new payment, vaccine due, delivered to the device while the app is in the background';
  if (systemKey === 'supermarket') return ar ? 'طلب جديد، فاتورة مدفوعة، نقص مخزون، وتصلك على الجهاز عندما يكون التطبيق في الخلفية' : 'New order, paid invoice, low stock, delivered to the device while the app is in the background';
  return ar ? 'حجز جديد، فاتورة مدفوعة، نقص مخزون، وتصلك على الجهاز عندما يكون التطبيق في الخلفية' : 'New booking, paid invoice, low stock, delivered to the device while the app is in the background';
};
