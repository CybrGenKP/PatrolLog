import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { insertPatrolSessionSchema, insertPointOfInterestSchema, type InsertPatrolSession, type InsertPointOfInterest, type PointOfInterest, type PatrolSession } from "@shared/schema";
import { Calendar, Car, Users, MapPin, Calculator, Plus, Trash2, Save, Download, RefreshCw, Mail, X } from "lucide-react";

export default function PatrolSession() {
  const { toast } = useToast();
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [pointsOfInterest, setPointsOfInterest] = useState<(InsertPointOfInterest & { tempId: string })[]>([]);
  const [calculations, setCalculations] = useState({ totalDistance: 0, totalDuration: "0h 0m" });

  // Get current date and time
  const now = new Date();
  const currentDate = now.toISOString().split('T')[0];
  const currentTime = now.toLocaleTimeString('en-NZ', { 
    hour: '2-digit', 
    minute: '2-digit', 
    hour12: false,
    timeZone: 'Pacific/Auckland' 
  });
  const currentTimeForInput = now.toTimeString().slice(0, 2) + now.toTimeString().slice(3, 5);

  // Form setup
  const form = useForm<InsertPatrolSession>({
    resolver: zodResolver(insertPatrolSessionSchema),
    defaultValues: {
      date: currentDate,
      patrolType: "",
      startTime: "",
      endTime: "",
      startKm: 0,
      endKm: 0,
      carNumber: "",
      carColour: "",
      incidentNumber: "",
      driverName: "",
      driverPhone: "",
      observer1Name: "",
      observer1Phone: "",
      observer2Name: "",
      observer2Phone: "",
      additionalNotes: "",
    },
  });

  // Get last patrol session for carry-forward
  const { data: lastSession } = useQuery({
    queryKey: ["/api/patrol-sessions/last/session"],
    enabled: !currentSessionId,
  });

  // Load last session data for carry-forward
  useEffect(() => {
    if (lastSession && !currentSessionId && typeof lastSession === 'object' && 'endKm' in lastSession) {
      const session = lastSession as PatrolSession;
      form.setValue("startKm", session.endKm || 0);
      form.setValue("carNumber", session.carNumber || "");
      form.setValue("carColour", session.carColour || "");
    }
  }, [lastSession, currentSessionId, form]);

  // Watch patrol type for automatic time population
  const patrolType = form.watch("patrolType");
  
  useEffect(() => {
    if (patrolType) {
      const timePresets = {
        "morning": { startTime: "1400", endTime: "1700" },
        "evening": { startTime: "2000", endTime: "2300" },
        "night": { startTime: "0000", endTime: "0300" }
      };
      
      const preset = timePresets[patrolType as keyof typeof timePresets];
      if (preset) {
        // Only set times if they're currently empty or match a previous preset
        const currentStart = form.getValues("startTime");
        const currentEnd = form.getValues("endTime");
        
        const shouldUpdate = !currentStart || !currentEnd || 
          Object.values(timePresets).some(p => p.startTime === currentStart && p.endTime === currentEnd);
        
        if (shouldUpdate) {
          form.setValue("startTime", preset.startTime);
          form.setValue("endTime", preset.endTime);
        }
      }
    }
  }, [patrolType, form]);

  // Watch form values for calculations
  const watchedValues = form.watch(["startKm", "endKm", "startTime", "endTime"]);

  useEffect(() => {
    const [startKm, endKm, startTime, endTime] = watchedValues;
    
    // Calculate distance
    const distance = (endKm || 0) - (startKm || 0);
    
    // Calculate duration
    let duration = "0h 0m";
    if (startTime && endTime && startTime.length === 4 && endTime.length === 4) {
      const startHour = parseInt(startTime.slice(0, 2));
      const startMin = parseInt(startTime.slice(2, 4));
      const endHour = parseInt(endTime.slice(0, 2));
      const endMin = parseInt(endTime.slice(2, 4));
      
      const start = new Date(2000, 0, 1, startHour, startMin);
      const end = new Date(2000, 0, 1, endHour, endMin);
      const diffMs = end.getTime() - start.getTime();
      
      if (diffMs > 0) {
        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        duration = `${hours}h ${minutes}m`;
      }
    }
    
    setCalculations({ totalDistance: Math.max(0, distance), totalDuration: duration });
  }, [watchedValues]);

  // Create patrol session mutation
  const createSessionMutation = useMutation({
    mutationFn: async (data: InsertPatrolSession) => {
      const response = await apiRequest("POST", "/api/patrol-sessions", data);
      return response.json();
    },
    onSuccess: (session) => {
      setCurrentSessionId(session.id);
      toast({ title: "Success", description: "Patrol session created successfully" });
      queryClient.invalidateQueries({ queryKey: ["/api/patrol-sessions"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create patrol session", variant: "destructive" });
    },
  });

  // Create POI mutation
  const createPOIMutation = useMutation({
    mutationFn: async (data: InsertPointOfInterest) => {
      const response = await apiRequest("POST", "/api/points-of-interest", data);
      return response.json();
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Point of interest saved" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save point of interest", variant: "destructive" });
    },
  });

  // Save session
  const handleSaveSession = async (data: InsertPatrolSession) => {
    let sessionId = currentSessionId;
    
    if (!sessionId) {
      const session = await createSessionMutation.mutateAsync(data);
      sessionId = session.id;
    }
    
    // Save all POIs
    for (const poi of pointsOfInterest) {
      if (sessionId) {
        await createPOIMutation.mutateAsync({
          sessionId: sessionId,
          location: poi.location,
          time: poi.time,
          comments: poi.comments,
        });
      }
    }
  };

  // Add new POI
  const addNewPOI = () => {
    const newPOI = {
      tempId: `temp-${Date.now()}`,
      sessionId: currentSessionId || "",
      location: "",
      time: currentTimeForInput,
      comments: "OK",
    };
    setPointsOfInterest([...pointsOfInterest, newPOI]);
  };

  // Remove POI
  const removePOI = (tempId: string) => {
    setPointsOfInterest(pointsOfInterest.filter(poi => poi.tempId !== tempId));
  };

  // Update POI
  const updatePOI = (tempId: string, field: keyof InsertPointOfInterest, value: string) => {
    setPointsOfInterest(pointsOfInterest.map(poi => 
      poi.tempId === tempId ? { ...poi, [field]: value } : poi
    ));
  };

  // Start new session
  const startNewSession = () => {
    const endKm = form.getValues("endKm");
    form.reset({
      date: currentDate,
      patrolType: "",
      startTime: "",
      endTime: "",
      startKm: endKm || 0,
      endKm: 0,
      carNumber: form.getValues("carNumber") || "",
      carColour: form.getValues("carColour") || "",
      incidentNumber: "",
      driverName: "",
      driverPhone: "",
      observer1Name: "",
      observer1Phone: "",
      observer2Name: "",
      observer2Phone: "",
      additionalNotes: "",
    });
    setCurrentSessionId(null);
    setPointsOfInterest([]);
    setCalculations({ totalDistance: 0, totalDuration: "0h 0m" });
  };

  // Email form state
  const [emailForm, setEmailForm] = useState({
    recipientEmail: '',
    senderEmail: 'info@cybrgen.nz'
  });
  const [isEmailSending, setIsEmailSending] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);

  // Send patrol report via email
  const sendPatrolEmail = async () => {
    if (!currentSessionId || !emailForm.recipientEmail) {
      toast({
        title: "Error",
        description: "Please save the session first and enter a recipient email address",
        variant: "destructive"
      });
      return;
    }

    // Ensure we're using the authorized sender email
    const emailData = {
      ...emailForm,
      senderEmail: 'info@cybrgen.nz' // Force correct sender email
    };

    setIsEmailSending(true);
    try {
      console.log('📧 Sending email request:', {
        sessionId: currentSessionId,
        emailData: emailData
      });
      
      await apiRequest('POST', '/api/patrol-sessions/' + currentSessionId + '/email', emailData);
      
      console.log('✅ Email sent successfully');
      toast({
        title: "Success",
        description: "Patrol report sent via email successfully",
      });
      
      // Reset email form and hide it
      setEmailForm({
        recipientEmail: '',
        senderEmail: 'info@cybrgen.nz'
      });
      setShowEmailForm(false);
    } catch (error) {
      console.error('❌ Failed to send email:', error);
      
      // Log detailed error information
      if (error && typeof error === 'object') {
        console.error('❌ Error details:', {
          message: (error as any).message,
          status: (error as any).status,
          response: (error as any).response
        });
      }
      
      // Show more specific error message
      const errorMessage = (error as any)?.message || (error as any)?.response?.message || "Failed to send patrol report via email";
      
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive"
      });
    } finally {
      setIsEmailSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-police-blue text-white shadow-lg">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <img 
                src="https://images.unsplash.com/photo-1624823183493-ed5832f48f18?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=100&h=100" 
                alt="New Zealand Police Badge" 
                className="w-12 h-12 rounded-full border-2 border-white object-cover" 
              />
              <div>
                <h1 className="text-2xl font-bold">Mount Roskill Community Patrol</h1>
                <p className="text-blue-100 text-sm">MRCP - Patrol Session Logger</p>
              </div>
            </div>
            <div className="text-right text-sm">
              <p>{now.toLocaleDateString('en-NZ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
              <p>{currentTime} NZDT</p>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Patrol Session Form */}
        <Card className="mb-8">
          <div className="bg-police-dark text-white px-6 py-4">
            <h2 className="text-xl font-semibold flex items-center">
              <Calendar className="mr-3" />
              New Patrol Session
            </h2>
          </div>
          
          <CardContent className="p-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleSaveSession)} className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Left Column */}
                  <div className="space-y-6">
                    {/* Session Details */}
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
                        <Calendar className="mr-2 text-police-blue" />
                        Session Details
                      </h3>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="date"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Date</FormLabel>
                              <FormControl>
                                <Input type="date" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={form.control}
                          name="patrolType"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Patrol Type</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select type" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="morning">Morning</SelectItem>
                                  <SelectItem value="evening">Evening</SelectItem>
                                  <SelectItem value="night">Night</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4 mt-4">
                        <FormField
                          control={form.control}
                          name="startTime"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Start Time (HHMM)</FormLabel>
                              <FormControl>
                                <Input 
                                  type="text" 
                                  maxLength={4}
                                  pattern="[0-9]{4}"
                                  placeholder="1430"
                                  data-time="hhmm"
                                  {...field}
                                  onChange={(e) => {
                                    const value = e.target.value.replace(/\D/g, '').slice(0, 4);
                                    field.onChange(value);
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={form.control}
                          name="endTime"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>End Time (HHMM)</FormLabel>
                              <FormControl>
                                <Input 
                                  type="text" 
                                  maxLength={4}
                                  pattern="[0-9]{4}"
                                  placeholder="1645"
                                  data-time="hhmm"
                                  {...field}
                                  onChange={(e) => {
                                    const value = e.target.value.replace(/\D/g, '').slice(0, 4);
                                    field.onChange(value);
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    {/* Vehicle Information */}
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
                        <Car className="mr-2 text-police-blue" />
                        Vehicle Information
                      </h3>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="carNumber"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Car Number</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="e.g., MRCP-01" 
                                  maxLength={20}
                                  {...field} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={form.control}
                          name="carColour"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Car Colour</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="e.g., White" 
                                  maxLength={30}
                                  {...field} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4 mt-4">
                        <FormField
                          control={form.control}
                          name="startKm"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Start KM</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  placeholder="Odometer reading"
                                  {...field}
                                  onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={form.control}
                          name="endKm"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>End KM</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  placeholder="Odometer reading"
                                  {...field}
                                  onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      
                      <div className="mt-4">
                        <FormField
                          control={form.control}
                          name="incidentNumber"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Police Incident Number</FormLabel>
                              <FormControl>
                                <div className="flex">
                                  <span className="inline-flex items-center px-3 text-sm text-gray-900 bg-gray-200 border border-r-0 border-gray-300 rounded-l-md">
                                    P
                                  </span>
                                  <Input 
                                    type="text"
                                    placeholder="2025010001" 
                                    maxLength={20}
                                    {...field}
                                    className="rounded-l-none"
                                    onChange={(e) => {
                                      const value = e.target.value.replace(/\D/g, '').slice(0, 20);
                                      field.onChange(value);
                                    }}
                                  />
                                </div>
                              </FormControl>
                              <p className="text-xs text-gray-500 mt-1">Numbers only (P prefix is automatic)</p>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-6">
                    {/* Personnel */}
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
                        <Users className="mr-2 text-police-blue" />
                        Personnel
                      </h3>
                      
                      <div className="space-y-4">
                        <FormField
                          control={form.control}
                          name="driverName"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Driver Name</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="Full name" 
                                  maxLength={100}
                                  {...field} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={form.control}
                          name="driverPhone"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Driver Phone</FormLabel>
                              <FormControl>
                                <Input 
                                  type="tel" 
                                  placeholder="021 123 4567" 
                                  maxLength={20}
                                  {...field} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    {/* Observer 1 */}
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <h3 className="text-lg font-medium text-gray-900 mb-4">Observer 1 (Optional)</h3>
                      <div className="space-y-4">
                        <FormField
                          control={form.control}
                          name="observer1Name"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Name</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="Full name" 
                                  maxLength={100}
                                  {...field} 
                                  value={field.value || ""} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={form.control}
                          name="observer1Phone"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Phone</FormLabel>
                              <FormControl>
                                <Input 
                                  type="tel" 
                                  placeholder="021 123 4567" 
                                  maxLength={20}
                                  {...field} 
                                  value={field.value || ""} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    {/* Observer 2 */}
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <h3 className="text-lg font-medium text-gray-900 mb-4">Observer 2 (Optional)</h3>
                      <div className="space-y-4">
                        <FormField
                          control={form.control}
                          name="observer2Name"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Name</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="Full name" 
                                  maxLength={100}
                                  {...field} 
                                  value={field.value || ""} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={form.control}
                          name="observer2Phone"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Phone</FormLabel>
                              <FormControl>
                                <Input 
                                  type="tel" 
                                  placeholder="021 123 4567" 
                                  maxLength={20}
                                  {...field} 
                                  value={field.value || ""} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    {/* Calculations */}
                    <div className="bg-police-light p-4 rounded-lg border-l-4 border-police-blue">
                      <h3 className="text-lg font-medium text-police-dark mb-3 flex items-center">
                        <Calculator className="mr-2" />
                        Auto Calculations
                      </h3>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label className="block text-sm font-medium text-police-dark mb-1">Total Distance</Label>
                          <div className="text-2xl font-bold text-police-blue">{calculations.totalDistance} km</div>
                        </div>
                        <div>
                          <Label className="block text-sm font-medium text-police-dark mb-1">Patrol Duration</Label>
                          <div className="text-2xl font-bold text-police-blue">{calculations.totalDuration}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>

        {/* Points of Interest */}
        <Card>
          <div className="bg-police-dark text-white px-6 py-4">
            <h2 className="text-xl font-semibold flex items-center">
              <MapPin className="mr-3" />
              Points of Interest
            </h2>
          </div>

          <CardContent className="p-6">
            {pointsOfInterest.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <MapPin className="mx-auto h-12 w-12 mb-4" />
                <p className="text-lg">No points of interest added yet</p>
                <p className="text-sm">Click "Add POI" to start logging patrol locations</p>
              </div>
            ) : (
              <div className="space-y-4">
                {pointsOfInterest.map((poi, index) => (
                  <div key={poi.tempId} className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <Label className="block text-sm font-medium text-gray-700 mb-2">Point of Interest</Label>
                        <Input 
                          placeholder="e.g., Mount Roskill School"
                          maxLength={200}
                          value={poi.location}
                          onChange={(e) => updatePOI(poi.tempId, 'location', e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="block text-sm font-medium text-gray-700 mb-2">Time (HHMM)</Label>
                        <Input 
                          type="text"
                          maxLength={4}
                          pattern="[0-9]{4}"
                          placeholder="1430"
                          data-time="hhmm"
                          value={poi.time}
                          onChange={(e) => {
                            const value = e.target.value.replace(/\D/g, '').slice(0, 4);
                            updatePOI(poi.tempId, 'time', value);
                          }}
                        />
                      </div>
                      <div className="relative">
                        <Label className="block text-sm font-medium text-gray-700 mb-2">Comments</Label>
                        <div className="flex">
                          <Input 
                            placeholder="OK"
                            maxLength={500}
                            value={poi.comments}
                            onChange={(e) => updatePOI(poi.tempId, 'comments', e.target.value)}
                            className="rounded-r-none"
                          />
                          <Button 
                            type="button" 
                            onClick={() => removePOI(poi.tempId)}
                            className="bg-red-500 hover:bg-red-600 rounded-l-none px-3"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                    
                    {/* Add POI button positioned after each POI entry */}
                    <div className="mt-4 flex justify-center">
                      <Button 
                        type="button" 
                        onClick={addNewPOI}
                        variant="outline"
                        className="border-green-600 text-green-600 hover:bg-green-600 hover:text-white"
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Add Another POI
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {/* Initial Add POI button when no POIs exist */}
            {pointsOfInterest.length === 0 && (
              <div className="flex justify-center mt-4">
                <Button 
                  type="button" 
                  onClick={addNewPOI}
                  className="bg-green-600 hover:bg-green-700"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Add POI
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Additional Notes */}
        <Card className="mb-8">
          <div className="bg-police-dark text-white px-6 py-4">
            <h2 className="text-xl font-semibold flex items-center">
              <Calendar className="mr-3" />
              Additional Notes
            </h2>
          </div>
          
          <CardContent className="p-6">
            <Form {...form}>
              <FormField
                control={form.control}
                name="additionalNotes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Additional Information</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value || ""}
                        maxLength={2000}
                        placeholder="Enter any additional notes, observations, or important information about this patrol session..."
                        className="min-h-[120px] resize-vertical"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </Form>
          </CardContent>
        </Card>

        {/* Action Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-between">
          <div className="flex flex-col sm:flex-row gap-4">
            <Button 
              onClick={form.handleSubmit(handleSaveSession)}
              disabled={createSessionMutation.isPending || createPOIMutation.isPending}
              className="bg-police-blue hover:bg-police-dark"
            >
              <Save className="mr-2 h-4 w-4" />
              Save Session
            </Button>
            
            <Button 
              type="button" 
              onClick={startNewSession}
              className="bg-green-600 hover:bg-green-700"
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Start New Session
            </Button>
            
            <Button 
              type="button" 
              onClick={() => setShowEmailForm(!showEmailForm)}
              variant="outline"
              className="border-blue-600 text-blue-600 hover:bg-blue-700 hover:text-white"
              disabled={!currentSessionId}
            >
              <Mail className="mr-2 h-4 w-4" />
              Email Report
            </Button>
          </div>
          
          {/* Community patrol car images */}
          <div className="hidden lg:flex items-center space-x-4">
            <img 
              src="https://pixabay.com/get/g4856d0aa0a2308836b9f1a6a222a4a3c4a07e682e514a11d54f014c6ff4d84b34fa4f9b76750ffda6ec33c8e1a6fc31902c84b3181c7064c9ed52e38a4b739e4_1280.jpg" 
              alt="New Zealand Police Patrol Car" 
              className="rounded-lg shadow-md w-24 h-16 object-cover" 
            />
            <img 
              src="https://images.unsplash.com/photo-1570018144715-43110363d70a?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=150&h=100" 
              alt="Community Safety Patrol Vehicle" 
              className="rounded-lg shadow-md w-24 h-16 object-cover" 
            />
          </div>
        </div>

        {/* Email Form */}
        {showEmailForm && (
          <Card className="mt-6 border-blue-200 bg-blue-50">
            <CardHeader>
              <CardTitle className="text-blue-800 flex items-center justify-between">
                <span className="flex items-center">
                  <Mail className="mr-2 h-5 w-5" />
                  Email Patrol Report
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowEmailForm(false)}
                  className="text-blue-600 hover:text-blue-800"
                >
                  <X className="h-4 w-4" />
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="recipientEmail" className="block text-sm font-medium text-gray-700 mb-2">
                    Recipient Email *
                  </Label>
                  <Input
                    id="recipientEmail"
                    type="email"
                    placeholder="supervisor@mrcp.nz"
                    maxLength={320}
                    value={emailForm.recipientEmail}
                    onChange={(e) => setEmailForm({ ...emailForm, recipientEmail: e.target.value })}
                    className="w-full"
                  />
                </div>
                <div>
                  <Label htmlFor="senderEmail" className="block text-sm font-medium text-gray-700 mb-2">
                    From Email
                  </Label>
                  <Input
                    id="senderEmail"
                    type="email"
                    maxLength={320}
                    value={emailForm.senderEmail}
                    onChange={(e) => setEmailForm({ ...emailForm, senderEmail: e.target.value })}
                    className="w-full"
                    placeholder="info@cybrgen.nz"
                  />
                </div>
              </div>
              
              <div className="mt-6 flex flex-col sm:flex-row gap-4 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowEmailForm(false)}
                  disabled={isEmailSending}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={sendPatrolEmail}
                  disabled={isEmailSending || !emailForm.recipientEmail}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  {isEmailSending ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Mail className="mr-2 h-4 w-4" />
                      Send PDF Report
                    </>
                  )}
                </Button>
              </div>
              
              <div className="mt-4 p-4 bg-blue-100 rounded-lg">
                <p className="text-sm text-blue-800">
                  <strong>Note:</strong> This will send a professional PDF report containing all patrol session details, 
                  points of interest, and calculations to the specified email address.
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-gray-800 text-white mt-12">
        <div className="container mx-auto px-4 py-6">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <div className="flex items-center space-x-4 mb-4 md:mb-0">
              <img 
                src="https://images.unsplash.com/photo-1593642632823-8f785ba67e45?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=60&h=60" 
                alt="Police Badge Emblem" 
                className="w-8 h-8 rounded-full object-cover" 
              />
              <p className="text-sm">Mount Roskill Community Patrol (MRCP)</p>
            </div>
            <div className="text-sm text-gray-400">
              <p>Keeping our community safe • Version 1.0</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
